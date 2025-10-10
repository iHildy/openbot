import { Client } from 'discord.js';
import { LongPollMonitor } from './longPollMonitor.js';
import { getActiveSessions } from '../database/prisma.js';
import { botConfig } from '../../config/bot.config.js';
import { logger } from '../../utils/logger.js';
import { logError } from '../../utils/errorHandler.js';

export class PollingManager {
  private client: Client;
  private activePollers: Map<string, LongPollMonitor> = new Map();
  private readonly maxConcurrentPolls = botConfig.polling.maxConcurrentPolls;

  constructor(client: Client) {
    this.client = client;
  }

  async startPolling(
    sessionId: string,
    discordChannelId: string
  ): Promise<void> {
    logger.info({ sessionId }, 'Attempting to start polling for session');

    if (this.activePollers.size >= this.maxConcurrentPolls) {
      logger.warn(
        { sessionId, maxConcurrentPolls: this.maxConcurrentPolls },
        'Max concurrent polls reached, cannot start polling'
      );
      return;
    }

    if (this.activePollers.has(sessionId)) {
      logger.warn({ sessionId }, 'Polling already active for session');
      return;
    }

    const monitor = new LongPollMonitor(
      this.client,
      sessionId,
      discordChannelId
    );
    this.activePollers.set(sessionId, monitor);

    try {
      await monitor.start();
      logger.info(
        { sessionId },
        'Polling started successfully, connection active'
      );
    } catch (error) {
      await logError(
        error instanceof Error ? error : new Error(String(error)),
        undefined,
        sessionId,
        this.client
      );
      this.activePollers.delete(sessionId);
    }
  }

  async stopPolling(sessionId: string): Promise<void> {
    logger.info({ sessionId }, 'Stopping polling, disconnecting connection');
    const monitor = this.activePollers.get(sessionId);
    if (monitor) {
      await monitor.stop();
      this.activePollers.delete(sessionId);
      logger.info(
        { sessionId },
        'Polling stopped successfully, connection disconnected'
      );
    } else {
      logger.warn({ sessionId }, 'No active poller found to stop');
    }
  }

  async resumeActiveSessions(): Promise<void> {
    logger.info('Resuming polling for active sessions');
    try {
      const activeSessions = await getActiveSessions();
      logger.info(
        { sessionCount: activeSessions.length },
        'Found active sessions to resume'
      );

      for (const session of activeSessions) {
        if (this.activePollers.size >= this.maxConcurrentPolls) {
          logger.warn(
            {
              sessionId: session.sessionId,
              maxConcurrentPolls: this.maxConcurrentPolls,
            },
            'Max concurrent polls reached, skipping session'
          );
          continue;
        }
        await this.startPolling(session.sessionId, session.discordChannelId);
      }
      logger.info(
        { activePollers: this.activePollers.size },
        'Resumed polling for active sessions'
      );
    } catch (error) {
      logger.error(
        { error: error instanceof Error ? error.message : 'Unknown error' },
        'Failed to resume active sessions'
      );
    }
  }

  getActivePollerCount(): number {
    return this.activePollers.size;
  }

  isPollingActive(sessionId: string): boolean {
    return this.activePollers.has(sessionId);
  }

  async shutdown(): Promise<void> {
    logger.info(
      { activePollers: this.activePollers.size },
      'Shutting down polling manager'
    );
    for (const [sessionId, monitor] of this.activePollers) {
      logger.info({ sessionId }, 'Stopping poller during shutdown');
      await monitor.stop();
    }
    this.activePollers.clear();
    logger.info('Polling manager shutdown complete');
  }
}
