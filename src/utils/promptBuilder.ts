export interface RepoSuggestionPromptOptions {
  task: string;
  guildName: string;
  channelName: string;
  channelDescription: string;
  messages: string[];
}

export function buildRepoSuggestionPrompt(
  options: RepoSuggestionPromptOptions
): string {
  const { task, guildName, channelName, channelDescription, messages } =
    options;

  return `User task: ${task}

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
}
