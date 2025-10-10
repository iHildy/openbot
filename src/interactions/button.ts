import {
  Client,
  ButtonInteraction,
  EmbedBuilder,
  ButtonBuilder,
  ButtonStyle,
  ActionRowBuilder,
} from 'discord.js';
import { JulesClient, Activity } from '../services/jules/client.js';
import { createApiErrorEmbed } from '../utils/embeds.js';
import { logError } from '../utils/errorHandler.js';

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

export default {
  id: 'button',
  type: 'button',
  disabled: false,
  async execute(client: Client, interaction: ButtonInteraction) {
    if (interaction.customId.startsWith('approve_plan_')) {
      const parts = interaction.customId.split('_');
      if (parts.length < 4) return;

      const sessionId = parts[2];
      const planId = parts[3];

      await interaction.deferUpdate();

      try {
        await julesClient.approvePlan(sessionId);

        const embed = new EmbedBuilder()
          .setTitle('✅ Plan Approved')
          .setDescription(
            `Plan ${planId} has been approved and the session is now in progress.`
          )
          .setColor(0x27ae60);

        await interaction.editReply({ embeds: [embed], components: [] });
      } catch (error) {
        await logError(
          error instanceof Error ? error : new Error(String(error)),
          undefined,
          undefined,
          interaction.client
        );
        await interaction.editReply({
          embeds: [createApiErrorEmbed('Jules', 'approve the plan')],
          components: [],
        });
      }
    } else if (interaction.customId.startsWith('reject_plan_')) {
      await interaction.deferUpdate();
      await interaction.editReply({
        content:
          'Plan rejection is not currently supported. Please contact the developers if you need to reject a plan.',
        embeds: [],
        components: [],
      });
    } else if (interaction.customId.startsWith('view_session_')) {
      const sessionId = interaction.customId.split('_')[2];
      await interaction.deferUpdate();

      try {
        const session = await julesClient.getSession(sessionId);
        await interaction.editReply({
          content: `View the session in Jules Web UI: ${session.url}`,
          embeds: [],
          components: [],
        });
      } catch (error) {
        await logError(
          error instanceof Error ? error : new Error(String(error)),
          undefined,
          undefined,
          interaction.client
        );
        await interaction.editReply({
          embeds: [createApiErrorEmbed('Jules', 'fetch session details')],
          components: [],
        });
      }
    } else if (interaction.customId.startsWith('cancel_session_')) {
      const sessionId = interaction.customId.split('_')[2];
      await interaction.deferUpdate();

      try {
        await client.pollingManager.stopPolling(sessionId);
        await interaction.editReply({
          content: 'Session polling has been cancelled.',
          embeds: [],
          components: [],
        });
      } catch (error) {
        await logError(
          error instanceof Error ? error : new Error(String(error)),
          undefined,
          undefined,
          interaction.client
        );
        await interaction.editReply({
          embeds: [
            createApiErrorEmbed('polling service', 'cancel session polling'),
          ],
          components: [],
        });
      }
    } else if (interaction.customId.startsWith('refresh_session_')) {
      const sessionId = interaction.customId.split('_')[2];
      await interaction.deferUpdate();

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
      } catch (error) {
        await logError(
          error instanceof Error ? error : new Error(String(error)),
          undefined,
          undefined,
          interaction.client
        );
        await interaction.editReply({
          embeds: [createApiErrorEmbed('Jules', 'refresh session status')],
          components: [],
        });
      }
    } else {
      await interaction.reply({
        embeds: [
          createApiErrorEmbed('button handler', 'process the interaction'),
        ],
        ephemeral: true,
      });
    }
  },
};
