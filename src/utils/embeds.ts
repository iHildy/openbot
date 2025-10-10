import { EmbedBuilder } from 'discord.js';

export const createSessionStartedEmbed = (sessionId: string, user: string) =>
  new EmbedBuilder()
    .setTitle('Session Started')
    .setDescription(`Session \`${sessionId}\` started by ${user}`)
    .setColor(0x3498db)
    .setTimestamp();

export const createActivityStartedEmbed = (
  activityId: string,
  description: string
) =>
  new EmbedBuilder()
    .setTitle('Activity Started')
    .setDescription(`Activity \`${activityId}\`: ${description}`)
    .setColor(0xf39c12)
    .setTimestamp();

export const createActivityCompletedEmbed = (
  activityId: string,
  result: string
) =>
  new EmbedBuilder()
    .setTitle('Activity Completed')
    .setDescription(`Activity \`${activityId}\` completed: ${result}`)
    .setColor(0x2ecc71)
    .setTimestamp();

export const createErrorEmbed = (error: string) =>
  new EmbedBuilder()
    .setTitle('Error')
    .setDescription(error)
    .setColor(0xe74c3c)
    .setTimestamp();

export const createCompletionEmbed = (
  title: string,
  description: string,
  url?: string
) =>
  new EmbedBuilder()
    .setTitle(title)
    .setDescription(description)
    .setColor(0x2ecc71)
    .setURL(url ?? null)
    .setTimestamp();
