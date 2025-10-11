import {
  ActionRowBuilder,
  ButtonInteraction,
  Client,
  EmbedBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import { createSession } from '../services/database/prisma.js';
import { JulesClient } from '../services/jules/client.js';
import { pendingConfirmations } from '../services/pendingConfirmations.js';
import {
  createApiErrorEmbed,
  createNotFoundErrorEmbed,
} from '../utils/embeds.js';
import { logger } from '../utils/logger.js';

const formatAlternatives = (
  alternatives: Array<{ repo: string; branch: string; reasoning: string }>
) =>
  alternatives
    .slice(0, 3)
    .map(
      (alternative) =>
        `${alternative.repo}/${alternative.branch}: ${alternative.reasoning}`
    )
    .join('\n') || 'None';

const buildSuggestionEmbed = (
  suggestion: {
    repo: string;
    branch: string;
    reasoning: string;
    confidence: number;
    alternatives: Array<{ repo: string; branch: string; reasoning: string }>;
  },
  status: { label: string; color: number; footer?: string }
) => {
  const embed = new EmbedBuilder()
    .setTitle('Jules Session Suggestion')
    .setDescription(
      `**Suggested:** ${suggestion.repo}/${suggestion.branch}\n` +
        `**Reasoning:** ${suggestion.reasoning}\n` +
        `**Confidence:** ${(suggestion.confidence * 100).toFixed(1)}%`
    )
    .addFields({
      name: 'Alternatives',
      value: formatAlternatives(suggestion.alternatives),
    })
    .addFields({
      name: 'Status',
      value: status.label,
    })
    .setColor(status.color);

  if (status.footer) {
    embed.setFooter({ text: status.footer });
  }

  return embed;
};

export default {
  id: 'repoConfirmation',
  type: 'button',
  disabled: false,
  async execute(client: Client, interaction: ButtonInteraction) {
    if (!['approve', 'deny', 'suggest'].includes(interaction.customId)) return;

    const data = pendingConfirmations.get(interaction.message!.id);
    if (!data)
      return interaction.reply({
        embeds: [
          createNotFoundErrorEmbed(
            'pending session data (session may have expired)'
          ),
        ],
        ephemeral: true,
      });

    const {
      suggestion,
      task,
      autoApprove,
      autoPr,
      guildName,
      channelName,
      channelDescription,
      messages,
    } = data;

    if (interaction.customId === 'approve') {
      await interaction.deferUpdate();

      const approvedEmbed = buildSuggestionEmbed(suggestion, {
        label: '✅ Approved',
        color: 0x2ecc71,
        footer: `Approved by ${interaction.user.tag}`,
      });

      await interaction.editReply({
        embeds: [approvedEmbed],
        components: [],
      });

      logger.info(
        {
          copilotSuggestionApproval: {
            discordUserId: interaction.user.id,
            discordChannelId: interaction.channelId,
            suggestedRepo: suggestion.repo,
            suggestedBranch: suggestion.branch,
            confidence: suggestion.confidence,
            task,
            autoApprove,
            autoPr,
          },
        },
        'User approved Copilot CLI repo suggestion, creating Jules session'
      );

      try {
        const julesClient = new JulesClient();
        const sources = await julesClient.listSources();
        const source = sources.find(
          (s) => s.id.toLowerCase() === `github/${suggestion.repo}`.toLowerCase()
        );
        if (!source) {
          logger.warn(
            {
              copilotSuggestionApproval: {
                discordUserId: interaction.user.id,
                discordChannelId: interaction.channelId,
                suggestedRepo: suggestion.repo,
                availableSources: sources.map((s) => s.id),
              },
            },
            'Suggested repository not found in Jules sources'
          );

          const notFoundEmbed = buildSuggestionEmbed(suggestion, {
            label: '❌ Repository not found in Jules sources',
            color: 0xe74c3c,
          });

          await interaction.editReply({
            embeds: [notFoundEmbed],
            components: [],
          });

          await interaction.followUp({
            embeds: [createNotFoundErrorEmbed('repository in Jules sources')],
            ephemeral: true,
          });
          return;
        }

        logger.info(
          {
            sessionId: 'pending',
            discordUserId: interaction.user.id,
            discordChannelId: interaction.channelId,
            repo: suggestion.repo,
            branch: suggestion.branch,
            task,
            copilotSuggestion: {
              confidence: suggestion.confidence,
              reasoning: suggestion.reasoning,
              alternativesCount: suggestion.alternatives.length,
            },
          },
          'Session creation started from Copilot CLI suggestion'
        );

        const session = await julesClient.createSession(
          task,
          source.id,
          suggestion.branch,
          {
            requirePlanApproval: autoApprove ? true : undefined,
            automationMode: autoPr ? 'AUTO_CREATE_PR' : undefined,
          }
        );

        logger.info(
          {
            sessionId: session.id,
            discordUserId: interaction.user.id,
            discordChannelId: interaction.channelId,
            repo: suggestion.repo,
            branch: suggestion.branch,
            state: session.state,
            copilotSuggestion: {
              confidence: suggestion.confidence,
              reasoning: suggestion.reasoning,
            },
          },
          'Session created successfully from Copilot CLI suggestion'
        );

        await createSession({
          sessionId: session.id,
          discordUserId: interaction.user.id,
          discordChannelId: interaction.channelId!,
          discordMessageId: interaction.id,
          prompt: task,
          sourceRepo: suggestion.repo,
          branch: suggestion.branch,
          status: 'created',
          guildName,
          channelName,
          channelDescription,
          contextMessages: messages,
          suggestedAlternatives: suggestion.alternatives,
        });

        // Start polling for the session
        logger.info(
          {
            sessionId: session.id,
            copilotSuggestion: {
              repo: suggestion.repo,
              branch: suggestion.branch,
              confidence: suggestion.confidence,
            },
          },
          'Starting session polling for Copilot-suggested session'
        );
        await client.pollingManager.startPolling(
          session.id,
          interaction.channelId!
        );
        logger.info(
          {
            sessionId: session.id,
            copilotSuggestion: {
              repo: suggestion.repo,
              branch: suggestion.branch,
            },
          },
          'Session polling started successfully for Copilot-suggested session'
        );

        const sessionEmbed = new EmbedBuilder()
          .setTitle('Jules Session Started')
          .setDescription(`[View Session](${session.url})`)
          .setColor(0x00ff00);

        await interaction.followUp({ embeds: [sessionEmbed], ephemeral: true });
      } catch (error) {
        logger.error(
          {
            discordUserId: interaction.user.id,
            discordChannelId: interaction.channelId,
            repo: suggestion.repo,
            branch: suggestion.branch,
            copilotSuggestion: {
              confidence: suggestion.confidence,
              reasoning: suggestion.reasoning,
            },
            error: error instanceof Error ? error.message : 'Unknown error',
          },
          'Session creation failed for Copilot CLI suggestion'
        );
        const errorEmbed = buildSuggestionEmbed(suggestion, {
          label: '❌ Failed to start session',
          color: 0xe74c3c,
        });

        await interaction.editReply({
          embeds: [errorEmbed],
          components: [],
        });

        await interaction.followUp({
          embeds: [createApiErrorEmbed('Jules', 'create the session')],
          ephemeral: true,
        });
      }
    } else if (interaction.customId === 'deny') {
      await interaction.deferUpdate();
      await interaction.editReply({
        content: 'Cancelled',
        embeds: [],
        components: [],
      });
      setTimeout(() => {
        interaction.message!.delete();
      }, 10000);
    } else if (interaction.customId === 'suggest') {
      const modal = new ModalBuilder()
        .setCustomId('suggest_alternative')
        .setTitle('Suggest Alternative Repo/Branch');

      const repoInput = new TextInputBuilder()
        .setCustomId('repo')
        .setLabel('Repository (owner/repo)')
        .setStyle(TextInputStyle.Short)
        .setValue(suggestion.repo)
        .setRequired(true);

      const branchInput = new TextInputBuilder()
        .setCustomId('branch')
        .setLabel('Branch')
        .setStyle(TextInputStyle.Short)
        .setValue(suggestion.branch)
        .setRequired(true);

      const reasonInput = new TextInputBuilder()
        .setCustomId('reason')
        .setLabel('Reason (optional)')
        .setStyle(TextInputStyle.Paragraph)
        .setRequired(false);

      const row1 = new ActionRowBuilder<TextInputBuilder>().addComponents(
        repoInput
      );
      const row2 = new ActionRowBuilder<TextInputBuilder>().addComponents(
        branchInput
      );
      const row3 = new ActionRowBuilder<TextInputBuilder>().addComponents(
        reasonInput
      );

      modal.addComponents(row1, row2, row3);

      await interaction.showModal(modal);
    }

    pendingConfirmations.delete(interaction.message!.id);
  },
};
