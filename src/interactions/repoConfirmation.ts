import {
  Client,
  ButtonInteraction,
  EmbedBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
} from 'discord.js';
import { JulesClient } from '../services/jules/client.js';
import { createSession } from '../services/database/prisma.js';
import { pendingConfirmations } from '../services/pendingConfirmations.js';

export default {
  id: 'repoConfirmation',
  type: 'button',
  disabled: false,
  async execute(client: Client, interaction: ButtonInteraction) {
    if (!['approve', 'deny', 'suggest'].includes(interaction.customId)) return;

    const data = pendingConfirmations.get(interaction.message!.id);
    if (!data)
      return interaction.reply({
        content: 'Session expired.',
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

      await interaction.editReply({
        content: 'Creating session...',
        embeds: [],
        components: [],
      });

      const julesClient = new JulesClient();
      const sources = await julesClient.listSources();
      const source = sources.find((s) => s.id === `github/${suggestion.repo}`);
      if (!source) {
        return interaction.editReply({
          content: 'Suggested repo not found in Jules sources.',
          embeds: [],
          components: [],
        });
      }

      try {
        const session = await julesClient.createSession(
          task,
          source.id,
          suggestion.branch,
          {
            requirePlanApproval: !autoApprove,
            automationMode: autoPr ? 'AUTO_CREATE_PR' : undefined,
          }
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
        await client.pollingManager.startPolling(
          session.id,
          interaction.channelId!
        );

        const sessionEmbed = new EmbedBuilder()
          .setTitle('Jules Session Started')
          .setDescription(`[View Session](${session.url})`)
          .setColor(0x00ff00);

        await interaction.editReply({ embeds: [sessionEmbed], components: [] });
      } catch {
        await interaction.editReply({
          content: 'Failed to create session.',
          embeds: [],
          components: [],
        });
      }
    } else if (interaction.customId === 'deny') {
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
