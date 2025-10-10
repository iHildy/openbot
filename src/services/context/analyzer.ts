import { executeCopilotCliWithJson } from '../copilot/cli.js';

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
    const prompt = `Based on the following Discord context and GitHub activity data, suggest the top 3 most relevant GitHub repositories and branches for the user's task.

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

IMPORTANT: Respond ONLY with valid JSON. Do not include any other text, explanations, or formatting. The response must be parseable JSON.

Return JSON in this exact format: {"suggestions": [{"repo": "owner/repo", "branch": "branch", "confidence": 0-100, "reasoning": "why"}, {"repo": "owner/repo", "branch": "branch", "confidence": 0-100, "reasoning": "why"}, {"repo": "owner/repo", "branch": "branch", "confidence": 0-100, "reasoning": "why"}]}`;

    const result = await executeCopilotCliWithJson<{
      suggestions: Array<{
        repo: string;
        branch: string;
        confidence: number;
        reasoning: string;
      }>;
    }>({
      prompt,
      model: 'gpt-4.1',
      allowAllTools: true,
      cwd: process.cwd(),
    });

    if (!result.success || !result.data) {
      throw new Error(`Context analysis failed: ${result.error}`);
    }

    return result.data.suggestions;
  }
}
