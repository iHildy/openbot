import { PrismaClient, Prisma } from '@prisma/client';
import { logger } from '../../utils/logger.js';
import { logError } from '../../utils/errorHandler.js';

const prisma = new PrismaClient();

export interface CreateSessionData {
  sessionId: string;
  discordUserId: string;
  discordChannelId: string;
  discordMessageId?: string;
  prompt: string;
  sourceRepo: string;
  branch: string;
  status: string;
  guildName?: string;
  channelName?: string;
  channelDescription?: string;
  contextMessages?: Prisma.InputJsonValue;
  suggestedAlternatives?: Prisma.InputJsonValue;
  pollingActive?: boolean;
  lastPolledAt?: Date;
  pollErrorCount?: number;
}

export async function createSession(data: CreateSessionData) {
  try {
    logger.info({ sessionId: data.sessionId }, 'Creating session in database');
    const result = await prisma.julesSession.create({ data });
    logger.info({ sessionId: data.sessionId }, 'Session created in database');
    return result;
  } catch (error) {
    await logError(
      error instanceof Error ? error : new Error(String(error)),
      undefined,
      data.sessionId
    );
    throw new Error(`Failed to create session: ${error}`);
  }
}

export async function updateSessionStatus(sessionId: string, status: string) {
  try {
    logger.info({ sessionId, status }, 'Updating session status');
    const result = await prisma.julesSession.update({
      where: { sessionId },
      data: { status },
    });
    logger.info({ sessionId, status }, 'Session status updated');
    return result;
  } catch (error) {
    await logError(
      error instanceof Error ? error : new Error(String(error)),
      undefined,
      sessionId
    );
    throw new Error(`Failed to update polling state: ${error}`);
  }
}

export async function updatePollingState(
  sessionId: string,
  pollingActive: boolean,
  lastPolledAt?: Date,
  pollErrorCount?: number
) {
  try {
    logger.info(
      { sessionId, pollingActive, lastPolledAt, pollErrorCount },
      'Updating polling state'
    );
    const data: Prisma.JulesSessionUpdateInput = { pollingActive };
    if (lastPolledAt !== undefined) data.lastPolledAt = lastPolledAt;
    if (pollErrorCount !== undefined) data.pollErrorCount = pollErrorCount;
    const result = await prisma.julesSession.update({
      where: { sessionId },
      data,
    });
    logger.info({ sessionId }, 'Polling state updated');
    return result;
  } catch (error) {
    await logError(
      error instanceof Error ? error : new Error(String(error)),
      undefined,
      sessionId
    );
    throw new Error(`Failed to update session status: ${error}`);
  }
}

export async function getActiveSessions() {
  try {
    logger.info('Retrieving active sessions');
    const result = await prisma.julesSession.findMany({
      where: { pollingActive: true },
    });
    logger.info(
      { activeSessionCount: result.length },
      'Active sessions retrieved'
    );
    return result;
  } catch (error) {
    logger.error(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      'Failed to get active sessions'
    );
    throw new Error(`Failed to get active sessions: ${error}`);
  }
}

export async function storeActivity(
  sessionId: string,
  type: string,
  content: string
) {
  try {
    logger.info({ sessionId, type }, 'Storing activity');
    const result = await prisma.sessionActivity.create({
      data: { sessionId, type, content },
    });
    logger.info(
      { sessionId, type, activityId: result.activityId },
      'Activity stored'
    );
    return result;
  } catch (error) {
    await logError(
      error instanceof Error ? error : new Error(String(error)),
      undefined,
      sessionId
    );
    throw new Error(`Failed to get active sessions: ${error}`);
  }
}

export { prisma };
