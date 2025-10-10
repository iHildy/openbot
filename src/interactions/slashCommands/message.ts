import {
  Client,
  ChatInputCommandInteraction,
  AutocompleteInteraction,
} from 'discord.js';
import { SlashCommandBuilder } from '@discordjs/builders';
import { JulesClient } from '../../services/jules/client.js';
import { prisma } from '../../services/database/prisma.js';
import { createApiErrorEmbed } from '../../utils/embeds.js';

const julesClient = new JulesClient();

const commandID = 'message';
export default {
  id: commandID,
  type: 'slashCommand',
  disabled: false,
  accessLevel: 'user',
  data: new SlashCommandBuilder()
    .setName(commandID)
    .setDescription('Send follow-up message to active session')
    .addStringOption((option) =>
      option
        .setName('session')
        .setDescription('Session ID')
        .setRequired(true)
        .setAutocomplete(true)
    )
    .addStringOption((option) =>
      option
        .setName('message')
        .setDescription('Message to send')
        .setRequired(true)
    ),
  async execute(
    client: Client,
    interaction: ChatInputCommandInteraction | AutocompleteInteraction
  ) {
    if (interaction.isAutocomplete()) {
      const focusedOption = interaction.options.getFocused(true);
      if (focusedOption.name === 'session') {
        const userSessions = await prisma.julesSession.findMany({
          where: { discordUserId: interaction.user.id },
          orderBy: { updatedAt: 'desc' },
          take: 25,
        });

        const choices = [];
        for (const s of userSessions) {
          try {
            const session = await julesClient.getSession(s.sessionId);
            choices.push({
              name: `${session.title || 'Untitled'} (${session.state})`,
              value: s.sessionId,
            });
          } catch {
            // Skip failed sessions
          }
        }

        await interaction.respond(choices.slice(0, 25));
      }
      return;
    }

    await interaction.deferReply();

    const sessionId = interaction.options.getString('session', true);
    const message = interaction.options.getString('message', true);

    try {
      await julesClient.sendMessage(sessionId, message);
      await interaction.editReply('Message sent successfully.');
    } catch {
      await interaction.editReply({
        embeds: [createApiErrorEmbed('Jules', 'send the message')],
      });
    }
  },
};
