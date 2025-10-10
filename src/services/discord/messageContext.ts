import { TextChannel, Message, ChannelType } from 'discord.js';
import { botConfig } from '../../config/bot.config.js';

export class MessageContextService {
  async fetchMessages(
    channel: TextChannel,
    limit: number = botConfig.messageContext.maxMessages
  ): Promise<Message[]> {
    if (channel.type !== ChannelType.GuildText) {
      throw new Error('Channel must be a text channel');
    }

    const clampedLimit = Math.min(limit, botConfig.messageContext.maxMessages);
    const messages = await channel.messages.fetch({ limit: clampedLimit });
    return Array.from(messages.values()).reverse();
  }

  formatContext(messages: Message[]): string {
    return messages.map((msg) => this.formatMessage(msg)).join('\n');
  }

  private formatMessage(message: Message): string {
    let content = message.content;

    if (content.length > botConfig.messageContext.maxMessageLength) {
      content =
        content.substring(0, botConfig.messageContext.maxMessageLength) + '...';
    }

    const parts: string[] = [`${message.author.username}: ${content}`];

    if (message.attachments.size > 0) {
      const attachmentNames = message.attachments
        .map((att) => att.name)
        .join(', ');
      parts.push(`[Attachments: ${attachmentNames}]`);
    }

    if (message.embeds.length > 0) {
      const embedTitles = message.embeds
        .map((embed) => embed.title || 'Untitled')
        .join(', ');
      parts.push(`[Embeds: ${embedTitles}]`);
    }

    return parts.join(' ');
  }
}
