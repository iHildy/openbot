import { SlashCommandBuilder } from '@discordjs/builders';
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
import { executeCopilotCliWithJson } from '../../services/copilot/cli.js';
import { pendingConfirmations } from '../../services/pendingConfirmations.js';
import {
  createApiErrorEmbed,
  createPermissionErrorEmbed,
} from '../../utils/embeds.js';
import { logger } from '../../utils/logger.js';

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

    // Check GitHub token for Copilot CLI authentication
    if (!process.env.GITHUB_TOKEN) {
      return interaction.editReply({
        embeds: [createApiErrorEmbed('GitHub', 'Copilot CLI authentication')],
      });
    }

    // AI Analysis
    const prompt = `User task: ${task}

Discord Context:
- Guild: ${guildName}
- Channel: ${channelName}
- Channel Description: ${channelDescription}

Recent Discord Messages: ${messages.join('\n')}

Based on the user's task and Discord context, use your tools to suggest the GitHub repo and branch that they are most likely referencing for this task. Consider:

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

Use your knowledge of GitHub repositories and development patterns to make the best suggestion.

IMPORTANT: Respond ONLY with valid JSON. Do not include any other text, explanations, or formatting. The response must be parseable JSON.

Return JSON in this exact format: {"repo": "owner/repo", "branch": "branch", "reasoning": "why", "confidence": 0.0-1.0, "alternatives": [{"repo": "owner/repo", "branch": "branch", "reasoning": "why"}]}`;

    logger.info(
      {
        aiAnalysis: {
          discordUserId: interaction.user.id,
          discordChannelId: interaction.channelId,
          task,
          contextMessagesCount: messages.length,
          guildName,
          channelName,
          promptLength: prompt.length,
        },
      },
      'Starting Copilot CLI analysis for repo suggestion'
    );

    const result = await executeCopilotCliWithJson<Suggestion>({
      prompt,
      model: 'gpt-4.1',
      allowAllTools: true,
      cwd: process.cwd(),
      maxRetries: 2, // Retry up to 2 times on JSON extraction failures
    });

    if (!result.success || !result.data) {
      logger.error(
        {
          aiAnalysis: {
            discordUserId: interaction.user.id,
            discordChannelId: interaction.channelId,
            success: false,
            error: result.error,
            rawOutputLength: result.rawOutput?.length || 0,
            retriesAttempted: result.retries || 0,
          },
        },
        'Copilot CLI analysis failed for repo suggestion'
      );

      // Provide user-friendly error messages based on the error type
      let embedDescription = 'The AI analysis failed to complete.';

      if (result.error?.includes('Failed to extract JSON from CLI output')) {
        embedDescription =
          'The AI analysis completed but returned data in an unexpected format. This usually resolves itself on retry.';
      } else if (result.error?.includes('GitHub')) {
        embedDescription =
          'GitHub Copilot CLI authentication failed. Ensure your GITHUB_TOKEN environment variable is set correctly.';
      }

      return interaction.editReply({
        embeds: [
          {
            title: '❌ Analysis Failed',
            description: embedDescription,
            color: 0xff0000,
            fields: [
              {
                name: 'Error Details',
                value: result.error || 'Unknown error occurred',
              },
            ],
          },
        ],
      });
    }

    const suggestion = result.data;

    logger.info(
      {
        aiAnalysis: {
          discordUserId: interaction.user.id,
          discordChannelId: interaction.channelId,
          success: true,
          suggestedRepo: suggestion.repo,
          suggestedBranch: suggestion.branch,
          confidence: suggestion.confidence,
          alternativesCount: suggestion.alternatives.length,
          reasoning: suggestion.reasoning,
          retriesUsed: result.retries || 0,
        },
      },
      'Copilot CLI analysis completed successfully'
    );

    // Present confirmation
    const embed = new EmbedBuilder()
      .setTitle('Jules Session Suggestion')
      .setDescription(
        `**Suggested:** ${suggestion.repo}/${suggestion.branch}\n**Reasoning:** ${suggestion.reasoning}\n**Confidence:** ${(suggestion.confidence * 100).toFixed(1)}%`
      )
      .addFields({
        name: 'Alternatives',
        value:
          suggestion.alternatives
            .slice(0, 3)
            .map((a) => `${a.repo}/${a.branch}: ${a.reasoning}`)
            .join('\n') || 'None',
      });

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
