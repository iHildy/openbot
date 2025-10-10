import { Client, EmbedBuilder, ModalSubmitInteraction } from 'discord.js';
import { createSession } from '../services/database/prisma.js';
import { GitHubClient } from '../services/github/client.js';
import { JulesClient } from '../services/jules/client.js';
import { pendingConfirmations } from '../services/pendingConfirmations.js';
import {
  createApiErrorEmbed,
  createNotFoundErrorEmbed,
} from '../utils/embeds.js';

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
        embeds: [
          createNotFoundErrorEmbed(
            'pending session data (session may have expired)'
          ),
        ],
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
    const source = sources.find(
      (s) => s.id.toLowerCase() === `github/${repo}`.toLowerCase()
    );
    if (!source) {
      return interaction.editReply({
        embeds: [createNotFoundErrorEmbed('repository in Jules sources')],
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
          embeds: [createNotFoundErrorEmbed('branch in the repository')],
          components: [],
        });
      }
    } catch {
      return interaction.editReply({
        embeds: [createApiErrorEmbed('GitHub', 'validate the branch')],
        components: [],
      });
    }

    // Create session
    try {
      const session = await julesClient.createSession(task, source.id, branch, {
        requirePlanApproval: autoApprove ? true : undefined,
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
        embeds: [createApiErrorEmbed('Jules', 'create the session')],
        components: [],
      });
    }

    pendingConfirmations.delete(interaction.message!.id);
  },
};
