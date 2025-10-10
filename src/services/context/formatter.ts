import { EmbedBuilder } from 'discord.js';
import { Activity } from '../jules/client.js';
import { Suggestion } from './analyzer.js';

export interface BranchSummary {
  lastCommit: string;
  age: string;
  commitCount: number;
}

export class SuggestionFormatter {
  formatSuggestions(
    suggestions: Suggestion[],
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

export class ActivityFormatter {
  formatActivity(activity: Activity): EmbedBuilder {
    const embed = new EmbedBuilder()
      .setTimestamp(new Date(activity.createTime))
      .setFooter({ text: `Originator: ${activity.originator}` });

    if (activity.agentMessaged) {
      embed
        .setTitle('🤖 Agent Message')
        .setDescription(activity.agentMessaged.agentMessage)
        .setColor(0x3498db);
    } else if (activity.userMessaged) {
      embed
        .setTitle('👤 User Message')
        .setDescription(activity.userMessaged.userMessage)
        .setColor(0x2ecc71);
    } else if (activity.planGenerated) {
      embed
        .setTitle('📋 Plan Generated')
        .setDescription('A new plan has been generated.')
        .setColor(0xf39c12);
      const steps = activity.planGenerated.plan.steps
        .map((step, i) => `${i + 1}. ${step.title}: ${step.description}`)
        .join('\n');
      embed.addFields({ name: 'Steps', value: steps, inline: false });
    } else if (activity.planApproved) {
      embed
        .setTitle('✅ Plan Approved')
        .setDescription(
          `Plan ${activity.planApproved.planId} has been approved.`
        )
        .setColor(0x27ae60);
    } else if (activity.progressUpdated) {
      embed
        .setTitle('📈 Progress Update')
        .setDescription(activity.progressUpdated.description)
        .setColor(0x9b59b6);
    } else if (activity.sessionCompleted) {
      embed
        .setTitle('🎉 Session Completed')
        .setDescription('The session has been completed.')
        .setColor(0x27ae60);
    } else if (activity.sessionFailed) {
      embed
        .setTitle('❌ Session Failed')
        .setDescription(`Reason: ${activity.sessionFailed.reason}`)
        .setColor(0xe74c3c);
    } else {
      embed
        .setTitle('Activity')
        .setDescription(activity.description || 'Unknown activity')
        .setColor(0x95a5a6);
    }

    if (activity.artifacts) {
      for (const artifact of activity.artifacts) {
        if (artifact.bashOutput) {
          embed.addFields({
            name: 'Bash Output',
            value: `\`\`\`\n${artifact.bashOutput.command}\n${artifact.bashOutput.output}\nExit code: ${artifact.bashOutput.exitCode}\n\`\`\``,
            inline: false,
          });
        } else if (artifact.changeSet?.gitPatch) {
          embed.addFields({
            name: 'Git Patch',
            value: `Suggested commit: ${artifact.changeSet.gitPatch.suggestedCommitMessage}\nPatch: ${artifact.changeSet.gitPatch.unidiffPatch.substring(0, 1000)}...`,
            inline: false,
          });
        } else if (artifact.media) {
          embed.addFields({
            name: 'Media',
            value: `Type: ${artifact.media.mimeType}`,
            inline: false,
          });
        } else if (artifact.changeSet) {
          embed.addFields({
            name: 'Change Set',
            value: `Source: ${artifact.changeSet.source}`,
            inline: false,
          });
        }
      }
    }

    return embed;
  }
}
