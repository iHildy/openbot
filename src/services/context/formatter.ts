import { EmbedBuilder } from 'discord.js';

export interface BranchSummary {
  lastCommit: string;
  age: string;
  commitCount: number;
}

export class SuggestionFormatter {
  formatSuggestions(
    suggestions: any[],
    branchSummaries: Map<string, BranchSummary>
  ): EmbedBuilder {
    const embed = new EmbedBuilder()
      .setTitle('GitHub Repository Suggestions')
      .setColor(0x00ff00);

    const primary = suggestions[0];
    if (primary) {
      const summary = branchSummaries.get(`${primary.repo}/${primary.branch}`);
      embed.addFields({
        name: `🏆 Primary Suggestion (${primary.confidence}% confidence)`,
        value: `**Repo:** ${primary.repo}\n**Branch:** ${primary.branch}\n**Reasoning:** ${primary.reasoning}\n${summary ? `**Last Commit:** ${summary.lastCommit}\n**Age:** ${summary.age}\n**Commits:** ${summary.commitCount}` : ''}`,
        inline: false,
      });
    }

    if (suggestions.length > 1) {
      const alternatives = suggestions.slice(1);
      embed.addFields({
        name: '💡 Alternative Suggestions',
        value: alternatives
          .map((s, i) => {
            const summary = branchSummaries.get(`${s.repo}/${s.branch}`);
            return `${i + 1}. **${s.repo}/${s.branch}** (${s.confidence}%)\n   ${s.reasoning}${summary ? `\n   Last: ${summary.lastCommit}, Age: ${summary.age}, Commits: ${summary.commitCount}` : ''}`;
          })
          .join('\n\n'),
        inline: false,
      });
    }

    return embed;
  }
}
