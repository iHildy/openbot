import {
  Client,
  ChatInputCommandInteraction,
  EmbedBuilder,
  ButtonBuilder,
  ButtonStyle,
  ActionRowBuilder,
  ChannelType,
  TextChannel,
} from 'discord.js';
import { SlashCommandBuilder } from '@discordjs/builders';
import { GitHubClient } from '../../services/github/client.js';
import {
  createPermissionErrorEmbed,
  createApiErrorEmbed,
} from '../../utils/embeds.js';

interface GitHubRepo {
  full_name: string;
  updated_at?: string | null | undefined;
  owner: { login: string };
  name: string;
}

interface Suggestion {
  repo: string;
  branch: string;
  reasoning: string;
  confidence: number;
  alternatives: Array<{ repo: string; branch: string; reasoning: string }>;
}
import { generateText } from 'ai';
import { openai } from '@ai-sdk/openai';
import { pendingConfirmations } from '../../services/pendingConfirmations.js';

const commandID = 'new';
export default {
  id: commandID,
  type: 'slashCommand',
  disabled: false,
  accessLevel: 'owner',
  data: new SlashCommandBuilder()
    .setName(commandID)
    .setDescription('Create a new Jules session')
    .addStringOption((option) =>
      option
        .setName('task')
        .setDescription('Task description')
        .setRequired(true)
    )
    .addIntegerOption((option) =>
      option
        .setName('context_messages')
        .setDescription('Messages to include for context')
        .setRequired(false)
        .setMinValue(1)
        .setMaxValue(100)
    )
    .addBooleanOption((option) =>
      option
        .setName('auto_approve')
        .setDescription('Auto-approve Jules plans')
        .setRequired(false)
    )
    .addBooleanOption((option) =>
      option
        .setName('auto_pr')
        .setDescription('Auto-create PR')
        .setRequired(false)
    ),
  async execute(client: Client, interaction: ChatInputCommandInteraction) {
    await interaction.deferReply();

    const ownerId = process.env.OWNER_ID || '';
    if (!ownerId || interaction.user.id !== ownerId) {
      return interaction.editReply({
        embeds: [createPermissionErrorEmbed('create new sessions')],
      });
    }

    const task = interaction.options.getString('task', true);
    const contextMessages =
      interaction.options.getInteger('context_messages') ?? 20;
    const autoApprove = interaction.options.getBoolean('auto_approve') ?? true;
    const autoPr = interaction.options.getBoolean('auto_pr') ?? true;

    // Gather context
    const guildName = interaction.guild?.name ?? 'DM';
    const channelName =
      interaction.channel?.type === ChannelType.GuildText
        ? (interaction.channel as TextChannel).name
        : 'DM';
    const channelDescription =
      interaction.channel?.type === ChannelType.GuildText
        ? (interaction.channel as TextChannel).topic || 'No description'
        : 'No description';

    let messages: string[] = [];
    try {
      const fetched = await interaction.channel?.messages.fetch({
        limit: contextMessages,
      });
      messages = Array.from(fetched?.values() ?? [])
        .map((m) => `${m.author.username}: ${m.content}`)
        .reverse();
    } catch {
      messages = ['Failed to fetch messages'];
    }

    // Fetch GitHub activity
    if (!process.env.GITHUB_TOKEN) {
      return interaction.editReply({
        embeds: [createApiErrorEmbed('GitHub', 'fetch repository data')],
      });
    }
    const githubUsername = interaction.user.username;
    const githubClient = new GitHubClient(process.env.GITHUB_TOKEN);
    let repos: GitHubRepo[] = [];
    try {
      repos = await githubClient.getUserRepos(githubUsername, 'updated');
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      repos = repos.filter(
        (r) => r.updated_at && new Date(r.updated_at) > thirtyDaysAgo
      );
    } catch {
      repos = [];
    }

    let activitySummary = '';
    for (const repo of repos.slice(0, 10)) {
      try {
        const branches = await githubClient.getRepoBranches(
          repo.owner.login,
          repo.name
        );
        for (const branch of branches.slice(0, 5)) {
          const commits = await githubClient.getRecentCommits(
            repo.owner.login,
            repo.name,
            branch.name,
            5
          );
          activitySummary += `Repo: ${repo.full_name}, Branch: ${branch.name}, Commits: ${commits.length}, Last: ${commits[0]?.commit?.committer?.date ?? 'none'}\n`;
        }
      } catch {}
    }

    // AI Analysis
    const prompt = `User task: ${task}

Context messages: ${messages.join('\n')}

GitHub activity: ${activitySummary}

Suggest the best GitHub repo and branch to work on this task. Return JSON: { "repo": "owner/repo", "branch": "branch", "reasoning": "why", "confidence": 0.0-1.0, "alternatives": [{"repo": "owner/repo", "branch": "branch", "reasoning": "why"}] }`;

    let suggestion: Suggestion;
    try {
      const result = await generateText({
        model: openai('gpt-4o'),
        prompt,
      });
      suggestion = JSON.parse(result.text);
    } catch {
      return interaction.editReply({
        embeds: [createApiErrorEmbed('AI service', 'analyze the task')],
      });
    }

    // Get branch activity for suggestion
    let branchActivity = '';
    try {
      const [owner, repo] = suggestion.repo.split('/');
      const commits = await githubClient.getRecentCommits(
        owner,
        repo,
        suggestion.branch,
        10
      );
      branchActivity = `Last commit: ${commits[0]?.commit?.committer?.date ?? 'none'}, Total commits: ${commits.length}`;
    } catch {
      branchActivity = 'Failed to fetch branch activity';
    }

    // Present confirmation
    const embed = new EmbedBuilder()
      .setTitle('Jules Session Suggestion')
      .setDescription(
        `**Suggested:** ${suggestion.repo}/${suggestion.branch}\n**Reasoning:** ${suggestion.reasoning}\n**Confidence:** ${(suggestion.confidence * 100).toFixed(1)}%`
      )
      .addFields(
        { name: 'Branch Activity', value: branchActivity },
        {
          name: 'Alternatives',
          value:
            suggestion.alternatives
              .slice(0, 3)
              .map((a) => `${a.repo}/${a.branch}: ${a.reasoning}`)
              .join('\n') || 'None',
        }
      );

    const approveButton = new ButtonBuilder()
      .setCustomId('approve')
      .setLabel('✅ Approve')
      .setStyle(ButtonStyle.Success);

    const denyButton = new ButtonBuilder()
      .setCustomId('deny')
      .setLabel('❌ Deny')
      .setStyle(ButtonStyle.Danger);

    const suggestButton = new ButtonBuilder()
      .setCustomId('suggest')
      .setLabel('🔄 Suggest Alternative')
      .setStyle(ButtonStyle.Secondary);

    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      approveButton,
      denyButton,
      suggestButton
    );

    const message = await interaction.editReply({
      embeds: [embed],
      components: [row],
    });

    pendingConfirmations.set(message.id, {
      suggestion,
      task,
      autoApprove,
      autoPr,
      guildName,
      channelName,
      channelDescription,
      messages,
    });
  },
};
