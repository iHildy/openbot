import { Client, EmbedBuilder, TextChannel } from 'discord.js';
import { logger } from '../../utils/logger.js';
import { shouldSendActivity } from '../../utils/validators.js';
import {
  storeActivity,
  updatePollingState,
  updateSessionStatus,
} from '../database/prisma.js';
import { Activity, JulesClient } from './client.js';
import { ActivityFormatter } from './formatters.js';

interface PollingState {
  lastActivityId: string | null;
  lastActivityTime: Date | null;
  pollInterval: number;
  consecutiveErrors: number;
  isActive: boolean;
  hasDegraded: boolean;
}

export class LongPollMonitor {
  private client: Client;
  private julesClient: JulesClient;
  private formatter: ActivityFormatter;
  private sessionId: string;
  private discordChannelId: string;
  private state: PollingState;
  private pollTimer?: NodeJS.Timeout;
  private readonly minInterval = 2000; // 2 seconds
  private readonly maxInterval = 15000; // 15 seconds
  private readonly maxBackoff = 300000; // 5 minutes
  private readonly maxRetries = 5;
  private readonly backoffMultiplier = 2;

  constructor(client: Client, sessionId: string, discordChannelId: string) {
    this.client = client;
    this.julesClient = new JulesClient();
    this.formatter = new ActivityFormatter();
    this.sessionId = sessionId;
    this.discordChannelId = discordChannelId;
    this.state = {
      lastActivityId: null,
      lastActivityTime: null,
      pollInterval: this.minInterval,
      consecutiveErrors: 0,
      isActive: false,
      hasDegraded: false,
    };
  }

  async start(): Promise<void> {
    if (this.state.isActive) {
      logger.warn(
        { sessionId: this.sessionId },
        'Attempted to start already active monitor'
      );
      return;
    }
    logger.info({ sessionId: this.sessionId }, 'Starting long poll monitor');
    this.state.isActive = true;
    await updatePollingState(this.sessionId, true, new Date(), 0);
    logger.info(
      { sessionId: this.sessionId },
      'Polling state updated to active'
    );

    // Wait 60 seconds before starting to poll to allow session to propagate
    logger.info(
      { sessionId: this.sessionId },
      'Waiting 60 seconds before starting polling to allow session propagation'
    );
    this.pollTimer = setTimeout(() => {
      if (!this.state.isActive) {
        return;
      }
      this.poll();
    }, 60000);
  }

  async stop(): Promise<void> {
    logger.info({ sessionId: this.sessionId }, 'Stopping long poll monitor');
    this.state.isActive = false;
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = undefined;
    }
    await updatePollingState(this.sessionId, false);
    logger.info(
      { sessionId: this.sessionId },
      'Polling state updated to inactive'
    );
  }

  private async poll(): Promise<void> {
    if (!this.state.isActive) return;

    logger.info(
      { sessionId: this.sessionId },
      'Attempting to establish connection for polling'
    );
    try {
      const activities = await this.julesClient.listActivities(this.sessionId);
      logger.info(
        { sessionId: this.sessionId },
        'Connection established successfully, retrieved activities'
      );

      // Additional validation in case listActivities doesn't catch all edge cases
      if (!activities || !Array.isArray(activities)) {
        logger.error(
          {
            sessionId: this.sessionId,
            activitiesType: typeof activities,
            activitiesValue: activities,
          },
          'listActivities returned invalid result'
        );
        throw new Error('Activities response is not a valid array');
      }

      const newActivities = this.filterNewActivities(activities);

      if (newActivities.length > 0) {
        logger.info(
          { sessionId: this.sessionId, newActivities: newActivities.length },
          'Processing new activities'
        );
        await this.processActivities(newActivities);
        this.resetPollingInterval();
      } else {
        this.increasePollingInterval();
      }

      if (this.state.consecutiveErrors > 0) {
        logger.info(
          {
            sessionId: this.sessionId,
            attempts: this.state.consecutiveErrors,
          },
          'Connection recovered after consecutive failures'
        );
      }
      this.state.consecutiveErrors = 0;
    } catch (error) {
      const isTimeout =
        (error as { code?: string }).code === 'ECONNABORTED' ||
        (error instanceof Error && error.message.includes('timeout'));
      logger.error(
        {
          sessionId: this.sessionId,
          error: error instanceof Error ? error.message : 'Unknown error',
          isTimeout,
          attempt: this.state.consecutiveErrors + 1,
        },
        isTimeout
          ? 'Connection timeout occurred'
          : 'Connection lost/disconnected'
      );
      await this.handleError();
    }

    if (this.state.isActive) {
      this.pollTimer = setTimeout(() => this.poll(), this.state.pollInterval);
    }
  }

  private filterNewActivities(activities: Activity[]): Activity[] {
    if (!this.state.lastActivityId) {
      // First poll, get all activities
      if (activities.length > 0) {
        this.state.lastActivityId = activities[activities.length - 1].id;
        this.state.lastActivityTime = new Date(
          activities[activities.length - 1].createTime
        );
      }
      return activities;
    }

    const newActivities: Activity[] = [];
    for (const activity of activities) {
      if (activity.id === this.state.lastActivityId) break;
      newActivities.unshift(activity);
    }

    if (newActivities.length > 0) {
      this.state.lastActivityId = newActivities[newActivities.length - 1].id;
      this.state.lastActivityTime = new Date(
        newActivities[newActivities.length - 1].createTime
      );
    }

    return newActivities;
  }

  private async processActivities(activities: Activity[]): Promise<void> {
    const channel = await this.getChannel();
    if (!channel) {
      logger.warn(
        { sessionId: this.sessionId },
        'Failed to get channel for activity notifications'
      );
      return;
    }

    for (const activity of activities) {
      logger.info(
        {
          sessionId: this.sessionId,
          activityId: activity.id,
          type: activity.originator,
          hasSessionCompleted: !!activity.sessionCompleted,
          hasSessionFailed: !!activity.sessionFailed,
        },
        'Processing activity'
      );

      await this.storeActivity(activity);

      if (activity.sessionCompleted || activity.sessionFailed) {
        const status = activity.sessionCompleted ? 'completed' : 'failed';
        logger.info(
          { sessionId: this.sessionId, status },
          'Session end detected'
        );
        await this.handleSessionEnd(activity, channel);
        return;
      }

      await this.sendActivityNotification(activity, channel);
    }
  }

  private async storeActivity(activity: Activity): Promise<void> {
    try {
      await storeActivity(
        this.sessionId,
        activity.originator,
        JSON.stringify(activity)
      );
    } catch (error) {
      console.error(`Failed to store activity ${activity.id}:`, error);
    }
  }

  private async handleSessionEnd(
    activity: Activity,
    channel: TextChannel
  ): Promise<void> {
    const status = activity.sessionCompleted ? 'completed' : 'failed';
    logger.info(
      { sessionId: this.sessionId, status },
      'Updating session status to completed/failed'
    );
    await updateSessionStatus(this.sessionId, status);

    const formatted = this.formatter.formatActivity(activity, this.sessionId);
    await channel.send({
      embeds: formatted.embeds,
      components: formatted.components,
      files: formatted.files,
    });

    logger.info(
      { sessionId: this.sessionId },
      'Session completed, stopping monitor'
    );
    await this.stop();
  }

  private async sendActivityNotification(
    activity: Activity,
    channel: TextChannel
  ): Promise<void> {
    // Check if this activity type should be sent to Discord
    if (!shouldSendActivity(activity)) {
      return;
    }

    const formatted = this.formatter.formatActivity(activity, this.sessionId);
    await channel.send({
      embeds: formatted.embeds,
      components: formatted.components,
      files: formatted.files,
    });
  }

  private resetPollingInterval(): void {
    this.state.pollInterval = this.minInterval;
  }

  private increasePollingInterval(): void {
    const now = new Date();
    const timeSinceLastActivity = this.state.lastActivityTime
      ? now.getTime() - this.state.lastActivityTime.getTime()
      : 0;

    // If no activity for 2 minutes, slow down polling
    if (timeSinceLastActivity > 120000) {
      this.state.pollInterval = Math.min(
        this.state.pollInterval * 1.5,
        this.maxInterval
      );
    }
  }

  private async handleError(): Promise<void> {
    this.state.consecutiveErrors++;
    logger.warn(
      {
        sessionId: this.sessionId,
        consecutiveErrors: this.state.consecutiveErrors,
        maxRetries: this.maxRetries,
      },
      'Polling error occurred'
    );

    if (
      this.state.consecutiveErrors >= this.maxRetries &&
      !this.state.hasDegraded
    ) {
      await this.degradePolling();
      return;
    }

    await updatePollingState(
      this.sessionId,
      true,
      new Date(),
      this.state.consecutiveErrors
    );

    const backoffDelay =
      Math.pow(this.backoffMultiplier, this.state.consecutiveErrors - 1) * 1000;
    this.state.pollInterval = Math.min(backoffDelay, this.maxBackoff);
    logger.info(
      {
        sessionId: this.sessionId,
        attempt: this.state.consecutiveErrors,
        newInterval: this.state.pollInterval,
      },
      'Scheduling reconnection attempt with backoff'
    );
  }

  private async degradePolling(): Promise<void> {
    this.state.hasDegraded = true;
    logger.error(
      {
        sessionId: this.sessionId,
        consecutiveErrors: this.state.consecutiveErrors,
      },
      'Polling degradation: session paused due to extended failures'
    );

    await updateSessionStatus(this.sessionId, 'paused');
    await updatePollingState(
      this.sessionId,
      false,
      new Date(),
      this.state.consecutiveErrors
    );

    const channel = await this.getChannel();
    if (channel) {
      const embed = new EmbedBuilder()
        .setTitle('Session Paused')
        .setDescription(
          'The session has been temporarily paused due to connection issues. It will be automatically resumed when possible.'
        )
        .setColor(0xffa500) // Orange
        .setTimestamp();
      await channel.send({ embeds: [embed] });
    }

    await this.stop();
  }

  private async getChannel(): Promise<TextChannel | null> {
    try {
      const channel = await this.client.channels.fetch(this.discordChannelId);
      return channel instanceof TextChannel ? channel : null;
    } catch (error) {
      console.error(`Failed to fetch channel ${this.discordChannelId}:`, error);
      return null;
    }
  }
}
