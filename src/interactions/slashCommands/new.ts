import { openai } from '@ai-sdk/openai';
import { SlashCommandBuilder } from '@discordjs/builders';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { experimental_createMCPClient, generateText } from 'ai';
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
import { pendingConfirmations } from '../../services/pendingConfirmations.js';
import {
  createApiErrorEmbed,
  createPermissionErrorEmbed,
} from '../../utils/embeds.js';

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

    // Check GitHub token for MCP authentication
    if (!process.env.GITHUB_TOKEN) {
      return interaction.editReply({
        embeds: [createApiErrorEmbed('GitHub', 'MCP authentication')],
      });
    }

    // Initialize GitHub MCP client
    let mcpClient;
    let mcpTools = {};
    let mcpAvailable = false;
    try {
      const githubMcpUrl = new URL('https://api.githubcopilot.com/mcp/');
      mcpClient = await experimental_createMCPClient({
        transport: new StreamableHTTPClientTransport(githubMcpUrl, {
          requestInit: {
            headers: {
              Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
            },
          },
        }),
      });
      mcpTools = await mcpClient.tools();
      mcpAvailable = Object.keys(mcpTools).length > 0;
      console.log(
        `[MCP] Initialized with ${Object.keys(mcpTools).length} tools`
      );
    } catch (error) {
      console.warn('Failed to initialize GitHub MCP client:', error);
      // Continue without MCP tools if initialization fails
    }

    // AI Analysis
    const prompt = `User task: ${task}

Discord Context:
- Guild: ${guildName}
- Channel: ${channelName}
- Channel Description: ${channelDescription}

Recent Discord Messages: ${messages.join('\n')}

${mcpAvailable ? "You have access to GitHub MCP tools to explore repositories, branches, and activity. Use these tools as needed to analyze the user's GitHub profile and suggest the most appropriate repository and branch for this task." : 'You do not have access to external tools. Make your best guess based on the task description and context.'}

Based on the user's task and Discord context, suggest the best GitHub repo and branch to work on this task. Consider:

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

${mcpAvailable ? 'Use the available tools to gather information about repositories and branches before making your suggestion.' : "Since you don't have access to external tools, use your general knowledge to make a reasonable suggestion."}

IMPORTANT: Respond ONLY with valid JSON. Do not include any other text, explanations, or formatting. The response must be parseable JSON.

Return JSON in this exact format: {"repo": "owner/repo", "branch": "branch", "reasoning": "why", "confidence": 0.0-1.0, "alternatives": [{"repo": "owner/repo", "branch": "branch", "reasoning": "why"}]}`;

    let suggestion: Suggestion;
    try {
      console.log(
        '[AI ANALYSIS] MCP available:',
        mcpAvailable,
        'tools:',
        Object.keys(mcpTools).length
      );

      const result = await generateText({
        model: openai('gpt-4o-mini'), // Use gpt-4o-mini for testing, cheaper and faster
        tools: mcpAvailable ? mcpTools : undefined,
        prompt,
      });

      console.log('[AI ANALYSIS] Raw AI response:', result.text);
      console.log(
        '[AI ANALYSIS] Tool calls made:',
        result.toolCalls?.length || 0
      );

      if (!result.text || result.text.trim() === '') {
        throw new Error('AI returned empty response');
      }

      suggestion = JSON.parse(result.text);
    } catch (error) {
      console.error('AI analysis failed:', error);
      // Fallback: provide a default suggestion without AI analysis
      console.log('[AI ANALYSIS] Using fallback suggestion');
      suggestion = {
        repo: 'ihildy/openbot', // Default to this repo as a fallback
        branch: 'main',
        reasoning:
          'Using default repository as fallback due to AI analysis failure',
        confidence: 0.1,
        alternatives: [],
      };
    } finally {
      // Close MCP client if it was initialized
      if (mcpClient) {
        try {
          await mcpClient.close();
        } catch (error) {
          console.warn('Failed to close MCP client:', error);
        }
      }
    }

    // Branch information will be provided by AI using MCP tools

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
