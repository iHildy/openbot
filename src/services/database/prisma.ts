import { PrismaClient, Prisma } from '@prisma/client';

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
    return await prisma.julesSession.create({ data });
  } catch (error) {
    throw new Error(`Failed to create session: ${error}`);
  }
}

export async function updateSessionStatus(sessionId: string, status: string) {
  try {
    return await prisma.julesSession.update({
      where: { sessionId },
      data: { status },
    });
  } catch (error) {
    throw new Error(`Failed to update session status: ${error}`);
  }
}

export async function updatePollingState(
  sessionId: string,
  pollingActive: boolean,
  lastPolledAt?: Date,
  pollErrorCount?: number
) {
  try {
    const data: Prisma.JulesSessionUpdateInput = { pollingActive };
    if (lastPolledAt !== undefined) data.lastPolledAt = lastPolledAt;
    if (pollErrorCount !== undefined) data.pollErrorCount = pollErrorCount;
    return await prisma.julesSession.update({
      where: { sessionId },
      data,
    });
  } catch (error) {
    throw new Error(`Failed to update polling state: ${error}`);
  }
}

export async function getActiveSessions() {
  try {
    return await prisma.julesSession.findMany({
      where: { pollingActive: true },
    });
  } catch (error) {
    throw new Error(`Failed to get active sessions: ${error}`);
  }
}

export async function storeActivity(
  sessionId: string,
  type: string,
  content: string
) {
  try {
    return await prisma.sessionActivity.create({
      data: { sessionId, type, content },
    });
  } catch (error) {
    throw new Error(`Failed to store activity: ${error}`);
  }
}

export { prisma };
