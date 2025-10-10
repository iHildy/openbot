import { Client, ChatInputCommandInteraction, EmbedBuilder } from 'discord.js';
import { SlashCommandBuilder } from '@discordjs/builders';
import { JulesClient } from '../../services/jules/client.js';
import { prisma } from '../../services/database/prisma.js';
import { createNotFoundErrorEmbed } from '../../utils/embeds.js';

const julesClient = new JulesClient();

function getColorForState(state: string): number {
  switch (state.toLowerCase()) {
    case 'queued':
      return 0x95a5a6;
    case 'planning':
      return 0xf39c12;
    case 'awaiting_plan_approval':
      return 0xe67e22;
    case 'awaiting_user_feedback':
      return 0x9b59b6;
    case 'in_progress':
      return 0x3498db;
    case 'paused':
      return 0x34495e;
    case 'failed':
      return 0xe74c3c;
    case 'completed':
      return 0x27ae60;
    default:
      return 0x95a5a6;
  }
}

const commandID = 'sessions';
export default {
  id: commandID,
  type: 'slashCommand',
  disabled: false,
  accessLevel: 'user',
  data: new SlashCommandBuilder()
    .setName(commandID)
    .setDescription('List your active/recent Jules sessions')
    .addStringOption((option) =>
      option
        .setName('status')
        .setDescription('Filter by status')
        .setRequired(false)
        .addChoices(
          { name: 'All', value: 'all' },
          { name: 'Queued', value: 'queued' },
          { name: 'Planning', value: 'planning' },
          { name: 'Awaiting Plan Approval', value: 'awaiting_plan_approval' },
          { name: 'Awaiting User Feedback', value: 'awaiting_user_feedback' },
          { name: 'In Progress', value: 'in_progress' },
          { name: 'Paused', value: 'paused' },
          { name: 'Failed', value: 'failed' },
          { name: 'Completed', value: 'completed' }
        )
    ),
  async execute(client: Client, interaction: ChatInputCommandInteraction) {
    await interaction.deferReply();

    const statusFilter = interaction.options.getString('status') || 'all';

    const userSessions = await prisma.julesSession.findMany({
      where: { discordUserId: interaction.user.id },
      orderBy: { updatedAt: 'desc' },
      take: 10,
    });

    const embeds: EmbedBuilder[] = [];

    for (const s of userSessions) {
      try {
        const session = await julesClient.getSession(s.sessionId);
        if (
          statusFilter !== 'all' &&
          session.state.toLowerCase() !== statusFilter
        )
          continue;

        const embed = new EmbedBuilder()
          .setTitle(session.title || 'Untitled Session')
          .setDescription(
            `Status: ${session.state}\n[View in Jules](${session.url})`
          )
          .addFields(
            {
              name: 'Prompt',
              value:
                session.prompt.length > 100
                  ? session.prompt.slice(0, 100) + '...'
                  : session.prompt,
              inline: false,
            },
            { name: 'Repo', value: s.sourceRepo, inline: true },
            { name: 'Branch', value: s.branch, inline: true },
            {
              name: 'Created',
              value: new Date(session.createTime).toLocaleString(),
              inline: true,
            }
          )
          .setColor(getColorForState(session.state));

        embeds.push(embed);
      } catch {
        // Skip sessions that fail to fetch
      }
    }

    if (embeds.length === 0) {
      return interaction.editReply({
        embeds: [createNotFoundErrorEmbed('sessions matching the criteria')],
      });
    }

    await interaction.editReply({ embeds });
  },
};
