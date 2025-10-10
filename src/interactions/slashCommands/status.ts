import {
  Client,
  ChatInputCommandInteraction,
  EmbedBuilder,
  ButtonBuilder,
  ButtonStyle,
  ActionRowBuilder,
} from 'discord.js';
import { SlashCommandBuilder } from '@discordjs/builders';
import { JulesClient, Activity } from '../../services/jules/client.js';
import { createApiErrorEmbed } from '../../utils/embeds.js';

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

function formatActivity(activity: Activity): string {
  const time = new Date(activity.createTime).toLocaleString();
  let desc = `${activity.originator}: ${activity.description}`;
  if (activity.agentMessaged) {
    desc += `\n${activity.agentMessaged.agentMessage.slice(0, 100)}${activity.agentMessaged.agentMessage.length > 100 ? '...' : ''}`;
  } else if (activity.userMessaged) {
    desc += `\n${activity.userMessaged.userMessage.slice(0, 100)}${activity.userMessaged.userMessage.length > 100 ? '...' : ''}`;
  } else if (activity.progressUpdated) {
    desc += `\n${activity.progressUpdated.title}: ${activity.progressUpdated.description.slice(0, 100)}${activity.progressUpdated.description.length > 100 ? '...' : ''}`;
  }
  return `${time}\n${desc}`;
}

const commandID = 'status';
export default {
  id: commandID,
  type: 'slashCommand',
  disabled: false,
  accessLevel: 'user',
  data: new SlashCommandBuilder()
    .setName(commandID)
    .setDescription('Check the status of a specific Jules session')
    .addStringOption((option) =>
      option
        .setName('session_id')
        .setDescription('The session ID to check')
        .setRequired(true)
    ),
  async execute(client: Client, interaction: ChatInputCommandInteraction) {
    await interaction.deferReply();

    const sessionId = interaction.options.getString('session_id', true);

    try {
      const session = await julesClient.getSession(sessionId);

      const activities = await julesClient.listActivities(sessionId);
      const recentActivities = activities.slice(-5).reverse();

      const sessionEmbed = new EmbedBuilder()
        .setTitle(session.title || 'Untitled Session')
        .setDescription(
          `Status: ${session.state}\n[View in Jules](${session.url})`
        )
        .addFields(
          {
            name: 'Prompt',
            value:
              session.prompt.length > 200
                ? session.prompt.slice(0, 200) + '...'
                : session.prompt,
            inline: false,
          },
          {
            name: 'Created',
            value: new Date(session.createTime).toLocaleString(),
            inline: true,
          },
          {
            name: 'Updated',
            value: new Date(session.updateTime).toLocaleString(),
            inline: true,
          }
        )
        .setColor(getColorForState(session.state));

      const embeds: EmbedBuilder[] = [sessionEmbed];

      if (recentActivities.length > 0) {
        const activitiesEmbed = new EmbedBuilder()
          .setTitle('Recent Activities')
          .setDescription(recentActivities.map(formatActivity).join('\n\n'))
          .setColor(0x3498db);
        embeds.push(activitiesEmbed);
      }

      const viewButton = new ButtonBuilder()
        .setCustomId(`view_session_${sessionId}`)
        .setLabel('View in Jules Web UI')
        .setStyle(ButtonStyle.Primary);

      const cancelButton = new ButtonBuilder()
        .setCustomId(`cancel_session_${sessionId}`)
        .setLabel('Cancel Session')
        .setStyle(ButtonStyle.Danger);

      const refreshButton = new ButtonBuilder()
        .setCustomId(`refresh_session_${sessionId}`)
        .setLabel('Refresh Status')
        .setStyle(ButtonStyle.Secondary);

      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        viewButton,
        cancelButton,
        refreshButton
      );

      await interaction.editReply({ embeds, components: [row] });
    } catch {
      await interaction.editReply({
        embeds: [createApiErrorEmbed('Jules', 'fetch session status')],
      });
    }
  },
};
