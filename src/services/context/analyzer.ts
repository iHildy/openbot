import { generateObject } from 'ai';
import { openai } from '@ai-sdk/openai';
import { z } from 'zod';

export interface GitHubRepo {
  full_name: string;
  updated_at: string;
}

export interface GitHubBranch {
  name: string;
}

export interface GitHubCommit {
  commit: {
    message: string;
    author: {
      date: string;
    };
  };
}

export interface ContextData {
  guildName?: string;
  channelName?: string;
  channelDescription?: string;
  previousMessages: string[];
  userTask: string;
  githubActivity: {
    repos: GitHubRepo[];
    branches: GitHubBranch[];
    commits: GitHubCommit[];
  };
}

export interface Suggestion {
  repo: string;
  branch: string;
  confidence: number;
  reasoning: string;
}

export class ContextAnalyzer {
  async analyzeContext(context: ContextData): Promise<Suggestion[]> {
    const prompt = `
Based on the following Discord context and GitHub activity data, suggest the top 3 most relevant GitHub repositories and branches for the user's task.

Discord Context:
- Guild: ${context.guildName || 'Unknown'}
- Channel: ${context.channelName || 'Unknown'}
- Channel Description: ${context.channelDescription || 'None'}
- Previous Messages: ${context.previousMessages.join('\n')}
- User Task: ${context.userTask}

GitHub Activity:
- Recent Repos: ${context.githubActivity.repos.map((r) => `${r.full_name} (${r.updated_at})`).join(', ')}
- Recent Branches: ${context.githubActivity.branches.map((b) => `${b.name}`).join(', ')}
- Recent Commits: ${context.githubActivity.commits.map((c) => `${c.commit.message} (${c.commit.author.date})`).join(', ')}

Analyze the context to infer branch purposes from commit messages and branch names. Return structured suggestions with confidence scores.
`;

    const { object } = await generateObject({
      model: openai('gpt-4-turbo'),
      schema: z.object({
        suggestions: z
          .array(
            z.object({
              repo: z.string(),
              branch: z.string(),
              confidence: z.number().min(0).max(100),
              reasoning: z.string(),
            })
          )
          .length(3),
      }),
      prompt,
    });

    return object.suggestions;
  }
}
