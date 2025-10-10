import {
  Client,
  ChatInputCommandInteraction,
  EmbedBuilder,
  ButtonBuilder,
  ButtonStyle,
  ActionRowBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ChannelType,
  TextChannel,
} from 'discord.js';
import { SlashCommandBuilder } from '@discordjs/builders';
import { GitHubClient } from '../../services/github/client.js';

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
import { JulesClient } from '../../services/jules/client.js';
import { createSession } from '../../services/database/prisma.js';
import { generateText } from 'ai';
import { openai } from '@ai-sdk/openai';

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
        content: 'You are not authorized to use this command.',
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
      return interaction.editReply({ content: 'GitHub token not configured.' });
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
      return interaction.editReply({ content: 'Failed to analyze with AI.' });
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

    // Store pending
    const pending = new Map();
    pending.set(message.id, {
      suggestion,
      task,
      autoApprove,
      autoPr,
      guildName,
      channelName,
      channelDescription,
      messages,
    });

    // Wait for response
    const collector = message.createMessageComponentCollector({
      time: 5 * 60 * 1000,
    });

    collector.on('collect', async (i) => {
      if (i.user.id !== interaction.user.id)
        return i.reply({ content: 'Not for you.', ephemeral: true });

      if (i.customId === 'approve') {
        await i.deferUpdate();

        const julesClient = new JulesClient();
        const sources = await julesClient.listSources();
        const source = sources.find(
          (s) => s.id === `github/${suggestion.repo}`
        );
        if (!source) {
          return i.editReply({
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

          const sessionEmbed = new EmbedBuilder()
            .setTitle('Jules Session Started')
            .setDescription(`[View Session](${session.url})`)
            .setColor(0x00ff00);

          await i.editReply({ embeds: [sessionEmbed], components: [] });
        } catch {
          await i.editReply({
            content: 'Failed to create session.',
            embeds: [],
            components: [],
          });
        }
      } else if (i.customId === 'deny') {
        await i.editReply({
          content: 'Session creation denied.',
          embeds: [],
          components: [],
        });
      } else if (i.customId === 'suggest') {
        const modal = new ModalBuilder()
          .setCustomId('suggest_alternative')
          .setTitle('Suggest Alternative Repo/Branch');

        const repoInput = new TextInputBuilder()
          .setCustomId('repo')
          .setLabel('Repository (owner/repo)')
          .setStyle(TextInputStyle.Short)
          .setRequired(true);

        const branchInput = new TextInputBuilder()
          .setCustomId('branch')
          .setLabel('Branch')
          .setStyle(TextInputStyle.Short)
          .setRequired(true);

        const row1 = new ActionRowBuilder<TextInputBuilder>().addComponents(
          repoInput
        );
        const row2 = new ActionRowBuilder<TextInputBuilder>().addComponents(
          branchInput
        );

        modal.addComponents(row1, row2);

        await i.showModal(modal);
      }

      collector.stop();
    });

    collector.on('end', () => {
      pending.delete(message.id);
    });
  },
};
