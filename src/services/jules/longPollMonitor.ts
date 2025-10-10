import { Client, TextChannel } from 'discord.js';
import { JulesClient, Activity } from './client.js';
import { ActivityFormatter } from './formatters.js';
import {
  updateSessionStatus,
  storeActivity,
  updatePollingState,
} from '../database/prisma.js';

interface PollingState {
  lastActivityId: string | null;
  lastActivityTime: Date | null;
  pollInterval: number;
  consecutiveErrors: number;
  isActive: boolean;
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
    };
  }

  async start(): Promise<void> {
    if (this.state.isActive) return;
    this.state.isActive = true;
    await updatePollingState(this.sessionId, true, new Date(), 0);
    this.poll();
  }

  async stop(): Promise<void> {
    this.state.isActive = false;
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = undefined;
    }
    await updatePollingState(this.sessionId, false);
  }

  private async poll(): Promise<void> {
    if (!this.state.isActive) return;

    try {
      const activities = await this.julesClient.listActivities(this.sessionId);
      const newActivities = this.filterNewActivities(activities);

      if (newActivities.length > 0) {
        await this.processActivities(newActivities);
        this.resetPollingInterval();
      } else {
        this.increasePollingInterval();
      }

      this.state.consecutiveErrors = 0;
    } catch (error) {
      console.error(`Error polling session ${this.sessionId}:`, error);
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
    if (!channel) return;

    for (const activity of activities) {
      await this.storeActivity(activity);

      if (activity.sessionCompleted || activity.sessionFailed) {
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
    await updateSessionStatus(this.sessionId, status);

    const formatted = this.formatter.formatActivity(activity, this.sessionId);
    await channel.send({
      embeds: formatted.embeds,
      components: formatted.components,
      files: formatted.files,
    });

    await this.stop();
  }

  private async sendActivityNotification(
    activity: Activity,
    channel: TextChannel
  ): Promise<void> {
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
    await updatePollingState(
      this.sessionId,
      true,
      new Date(),
      this.state.consecutiveErrors
    );

    if (this.state.consecutiveErrors >= this.maxRetries) {
      console.error(
        `Max retries reached for session ${this.sessionId}, stopping monitor`
      );
      await this.stop();
      return;
    }

    const backoffDelay =
      Math.pow(this.backoffMultiplier, this.state.consecutiveErrors - 1) * 1000;
    this.state.pollInterval = Math.min(backoffDelay, this.maxInterval);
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
