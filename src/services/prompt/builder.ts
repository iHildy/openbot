import { TextChannel } from 'discord.js';
import { botConfig } from '../../config/bot.config.js';
import { executeCopilotCli } from '../copilot/cli.js';
import { MessageContextService } from '../discord/messageContext.js';

const SYSTEM_PROMPT = `You are an expert prompt engineer specializing in crafting prompts for coding agents.

Given a user's coding task and recent Discord conversation context, generate an optimized prompt for Jules, a coding agent that works on GitHub repositories.

The prompt should be clear, specific, and include all relevant context from the conversation. Focus on the core task while incorporating any constraints, preferences, or additional details mentioned.

Structure the prompt professionally and directly.`;

const PROMPT_TEMPLATE = `User Task: {task}

Conversation Context:
{context}

Generate an optimized prompt for Jules:`;

export class PromptBuilder {
  private messageContext = new MessageContextService();

  async buildPrompt(
    taskPrompt: string,
    channel: TextChannel,
    contextMessages: number = botConfig.messageContext.maxMessages
  ): Promise<string> {
    const messages = await this.messageContext.fetchMessages(
      channel,
      contextMessages
    );
    const context = this.messageContext.formatContext(messages);

    const prompt = PROMPT_TEMPLATE.replace('{task}', taskPrompt).replace(
      '{context}',
      context
    );

    const fullPrompt = `${SYSTEM_PROMPT}\n\n${prompt}`;

    const result = await executeCopilotCli({
      prompt: fullPrompt,
      model: 'gpt-4.1',
      allowAllTools: true,
      cwd: process.cwd(),
    });

    if (!result.success) {
      throw new Error(`Prompt building failed: ${result.error}`);
    }

    return result.output.trim();
  }
}
