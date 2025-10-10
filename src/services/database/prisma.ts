import { PrismaClient } from '@prisma/client';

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
  contextMessages?: any;
  suggestedAlternatives?: any;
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

export async function getUserPreferences(discordUserId: string) {
  // TODO: Implement user preferences table and query
  return {};
}

export { prisma };
