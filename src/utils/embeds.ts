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

export const createPermissionErrorEmbed = (action: string) =>
  new EmbedBuilder()
    .setTitle('Permission Denied')
    .setDescription(`You don't have permission to ${action}.`)
    .setColor(0xe74c3c)
    .setTimestamp();

export const createInputErrorEmbed = (field: string, reason: string) =>
  new EmbedBuilder()
    .setTitle('Invalid Input')
    .setDescription(`The ${field} is invalid: ${reason}`)
    .setColor(0xe67e22)
    .setTimestamp();

export const createApiErrorEmbed = (service: string, action: string) =>
  new EmbedBuilder()
    .setTitle('Service Error')
    .setDescription(
      `Failed to ${action} with ${service}. Please try again later or contact support if the issue persists.`
    )
    .setColor(0xe74c3c)
    .setTimestamp();

export const createNotFoundErrorEmbed = (resource: string) =>
  new EmbedBuilder()
    .setTitle('Not Found')
    .setDescription(
      `The requested ${resource} could not be found. Please check your input and try again.`
    )
    .setColor(0xe67e22)
    .setTimestamp();

export const createTimeoutErrorEmbed = (action: string) =>
  new EmbedBuilder()
    .setTitle('Timeout Error')
    .setDescription(`The ${action} timed out. Please try again.`)
    .setColor(0xe74c3c)
    .setTimestamp();
