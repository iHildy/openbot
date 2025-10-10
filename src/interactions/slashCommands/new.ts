import { openai } from '@ai-sdk/openai';
import { SlashCommandBuilder } from '@discordjs/builders';
import { generateText } from 'ai';
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  ChatInputCommandInteraction,
  Client,
  EmbedBuilder,
  TextChannel,
} from 'discord.js';
import { GitHubClient } from '../../services/github/client.js';
import { pendingConfirmations } from '../../services/pendingConfirmations.js';
import {
  createApiErrorEmbed,
  createPermissionErrorEmbed,
} from '../../utils/embeds.js';

interface GitHubRepo {
  full_name: string;
  updated_at?: string | null | undefined;
  owner: { login: string };
  name: string;
  default_branch?: string;
  description?: string | null;
}

interface Suggestion {
  repo: string;
  branch: string;
  reasoning: string;
  confidence: number;
  alternatives: Array<{ repo: string; branch: string; reasoning: string }>;
}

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
      // Keep all repos but prioritize recently updated ones in the summary
      // The 30-day filter was too restrictive and missed relevant repos
    } catch {
      repos = [];
    }

    let activitySummary = '';
    // Get comprehensive activity data
    for (const repo of repos.slice(0, 20)) {
      try {
        const branches = await githubClient.getRepoBranches(
          repo.owner.login,
          repo.name
        );
        const defaultBranch =
          branches.find((b) => b.name === repo.default_branch) || branches[0];

        if (defaultBranch) {
          const commits = await githubClient.getRecentCommits(
            repo.owner.login,
            repo.name,
            defaultBranch.name,
            5
          );
          const description = repo.description ? ` (${repo.description})` : '';
          activitySummary += `Repo: ${repo.full_name}${description}, Default Branch: ${defaultBranch.name}, Recent Commits: ${commits.length}, Last: ${commits[0]?.commit?.committer?.date ?? 'none'}, Total Branches: ${branches.length}\n`;
        }

        // Also check other recent branches if they have activity
        for (const branch of branches
          .slice(0, 3)
          .filter((b) => b.name !== defaultBranch?.name)) {
          const commits = await githubClient.getRecentCommits(
            repo.owner.login,
            repo.name,
            branch.name,
            3
          );
          if (commits.length > 0) {
            activitySummary += `  └─ Branch: ${branch.name}, Commits: ${commits.length}, Last: ${commits[0]?.commit?.committer?.date ?? 'none'}\n`;
          }
        }
      } catch {}
    }

    // Also get recent user events for additional context
    let userEvents = '';
    try {
      const events = await githubClient.getUserEvents(githubUsername);
      const recentEvents = events.slice(0, 10);
      userEvents = recentEvents
        .map((event: { repo?: { name?: string }; type: string | null; created_at: string | null }) => {
          const repo = event.repo?.name || 'unknown';
          const type = event.type;
          const created = event.created_at;
          return `${type} in ${repo} at ${created}`;
        })
        .join('\n');
    } catch {
      userEvents = 'Failed to fetch user events';
    }

    // AI Analysis
    const prompt = `User task: ${task}

Discord Context:
- Guild: ${guildName}
- Channel: ${channelName}
- Channel Description: ${channelDescription}

Recent Discord Messages: ${messages.join('\n')}

GitHub Activity Summary: ${activitySummary}

Recent GitHub Events: ${userEvents}

Based on the user's task, Discord context (guild, channel, recent messages), and GitHub activity, suggest the best GitHub repo and branch to work on this task. Consider:

1. **Task Content Matching (High Priority)**: Match the task description to repo purpose and functionality
   - Web/app features like payment schedules, admin pages → web application repos
   - Discord bot features → bot repos
   - Documentation tasks → docs repos
   - Website/portfolio tasks → personal site repos

2. **Contextual Relevance (Medium Priority)**:
   - Discord channel name/description indicating project type
   - Repo and branch names that semantically match the task
   - Recent activity patterns showing active development areas

3. **Recency (Lower Priority)**: Use recent activity as a tiebreaker, not primary criteria
   - Prefer repos with ongoing development over dormant ones
   - But don't let recency override clear semantic mismatches

Analyze each repo's likely purpose based on its name and activity patterns, then match to the task requirements. Return JSON: { "repo": "owner/repo", "branch": "branch", "reasoning": "why", "confidence": 0.0-1.0, "alternatives": [{"repo": "owner/repo", "branch": "branch", "reasoning": "why"}] }`;

    let suggestion: Suggestion;
    try {
      const result = await generateText({
        model: openai('gpt-4.1'),
        prompt,
      });
      suggestion = JSON.parse(result.text);
    } catch {
      return interaction.editReply({
        embeds: [createApiErrorEmbed('AI service', 'analyze the task')],
      });
    }

    // Get branch activity and all branches for suggestion
    let branchActivity = '';
    let allBranches = '';
    try {
      const [owner, repo] = suggestion.repo.split('/');
      const branches = await githubClient.getRepoBranches(owner, repo);
      allBranches = branches.map((b) => b.name).join(', ');

      const commits = await githubClient.getRecentCommits(
        owner,
        repo,
        suggestion.branch,
        10
      );
      branchActivity = `Last commit: ${commits[0]?.commit?.committer?.date ?? 'none'}, Total commits: ${commits.length}`;
    } catch {
      branchActivity = 'Failed to fetch branch activity';
      allBranches = 'Failed to fetch branches';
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
          name: 'Available Branches',
          value:
            allBranches.length > 1024
              ? allBranches.substring(0, 1021) + '...'
              : allBranches,
        },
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
