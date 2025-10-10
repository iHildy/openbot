import { Client, ModalSubmitInteraction, EmbedBuilder } from 'discord.js';
import { JulesClient } from '../services/jules/client.js';
import { GitHubClient } from '../services/github/client.js';
import { createSession } from '../services/database/prisma.js';
import { pendingConfirmations } from '../services/pendingConfirmations.js';

export default {
  id: 'suggest_alternative',
  type: 'modal',
  disabled: false,
  async execute(client: Client, interaction: ModalSubmitInteraction) {
    await interaction.deferUpdate();

    const repo = interaction.fields.getTextInputValue('repo');
    const branch = interaction.fields.getTextInputValue('branch');
    const reason = interaction.fields.getTextInputValue('reason');

    const data = pendingConfirmations.get(interaction.message!.id);
    if (!data)
      return interaction.editReply({
        content: 'Session expired.',
        embeds: [],
        components: [],
      });

    const {
      task,
      autoApprove,
      autoPr,
      guildName,
      channelName,
      channelDescription,
      messages,
    } = data;

    // Validate repo
    const julesClient = new JulesClient();
    const sources = await julesClient.listSources();
    const source = sources.find((s) => s.id === `github/${repo}`);
    if (!source) {
      return interaction.editReply({
        content: 'Repo not found in Jules sources.',
        embeds: [],
        components: [],
      });
    }

    // Validate branch
    const githubClient = new GitHubClient(process.env.GITHUB_TOKEN!);
    try {
      const [owner, repoName] = repo.split('/');
      const branches = await githubClient.getRepoBranches(owner, repoName);
      if (!branches.find((b) => b.name === branch)) {
        return interaction.editReply({
          content: 'Branch not found.',
          embeds: [],
          components: [],
        });
      }
    } catch {
      return interaction.editReply({
        content: 'Failed to validate branch.',
        embeds: [],
        components: [],
      });
    }

    // Create session
    try {
      const session = await julesClient.createSession(task, source.id, branch, {
        requirePlanApproval: !autoApprove,
        automationMode: autoPr ? 'AUTO_CREATE_PR' : undefined,
      });

      await createSession({
        sessionId: session.id,
        discordUserId: interaction.user.id,
        discordChannelId: interaction.channelId!,
        discordMessageId: interaction.id,
        prompt: task,
        sourceRepo: repo,
        branch: branch,
        status: 'created',
        guildName,
        channelName,
        channelDescription,
        contextMessages: messages,
        suggestedAlternatives: [{ repo, branch, reason }],
      });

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

    pendingConfirmations.delete(interaction.message!.id);
  },
};
