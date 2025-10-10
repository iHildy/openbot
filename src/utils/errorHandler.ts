import { randomUUID } from 'crypto';
import { Client } from 'discord.js';
import { botConfig } from '../config/bot.config.js';
import { logger } from './logger.js';

export function generateCorrelationId(): string {
  return randomUUID();
}

export async function logError(
  error: Error | string,
  correlationId?: string,
  sessionId?: string,
  client?: Client
): Promise<void> {
  const id = correlationId || generateCorrelationId();
  const err = typeof error === 'string' ? new Error(error) : error;

  logger.error({
    correlationId: id,
    sessionId,
    error: err.message,
    stack: err.stack,
  });

  if (isCriticalError(err)) {
    await sendCriticalErrorDM(err, id, sessionId, client);
  }
}

function isCriticalError(error: Error): boolean {
  const message = error.message.toLowerCase();
  return (
    message.includes('api') ||
    message.includes('julesapierror') ||
    message.includes('failed to create session') ||
    (message.includes('polling') && message.includes('failed')) ||
    message.includes('failed to extract json from cli output') ||
    message.includes('copilot cli failed')
  );
}

async function sendCriticalErrorDM(
  error: Error,
  correlationId: string,
  sessionId?: string,
  client?: Client
): Promise<void> {
  if (!client || !botConfig.ownerId) return;

  try {
    const user = await client.users.fetch(botConfig.ownerId);
    const message = `**Critical Error**\nCorrelation ID: ${correlationId}\nSession ID: ${sessionId || 'N/A'}\nTimestamp: ${new Date().toISOString()}\nError: ${error.message}`;
    await user.send(message);
  } catch (dmError) {
    logger.error({ error: 'Failed to send critical error DM', dmError });
  }
}
