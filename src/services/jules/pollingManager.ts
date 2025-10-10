import { Client } from 'discord.js';
import { LongPollMonitor } from './longPollMonitor.js';
import { getActiveSessions } from '../database/prisma.js';
import { botConfig } from '../../config/bot.config.js';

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
    if (this.activePollers.size >= this.maxConcurrentPolls) {
      console.warn(
        `Max concurrent polls reached (${this.maxConcurrentPolls}), cannot start polling for session ${sessionId}`
      );
      return;
    }

    if (this.activePollers.has(sessionId)) {
      console.warn(`Polling already active for session ${sessionId}`);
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
      console.log(`Started polling for session ${sessionId}`);
    } catch (error) {
      console.error(`Failed to start polling for session ${sessionId}:`, error);
      this.activePollers.delete(sessionId);
    }
  }

  async stopPolling(sessionId: string): Promise<void> {
    const monitor = this.activePollers.get(sessionId);
    if (monitor) {
      await monitor.stop();
      this.activePollers.delete(sessionId);
      console.log(`Stopped polling for session ${sessionId}`);
    }
  }

  async resumeActiveSessions(): Promise<void> {
    try {
      const activeSessions = await getActiveSessions();
      for (const session of activeSessions) {
        if (this.activePollers.size >= this.maxConcurrentPolls) {
          console.warn(
            `Max concurrent polls reached, skipping session ${session.sessionId}`
          );
          continue;
        }
        await this.startPolling(session.sessionId, session.discordChannelId);
      }
      console.log(
        `Resumed polling for ${this.activePollers.size} active sessions`
      );
    } catch (error) {
      console.error('Failed to resume active sessions:', error);
    }
  }

  getActivePollerCount(): number {
    return this.activePollers.size;
  }

  isPollingActive(sessionId: string): boolean {
    return this.activePollers.has(sessionId);
  }

  async shutdown(): Promise<void> {
    for (const [, monitor] of this.activePollers) {
      await monitor.stop();
    }
    this.activePollers.clear();
    console.log('Polling manager shutdown complete');
  }
}
