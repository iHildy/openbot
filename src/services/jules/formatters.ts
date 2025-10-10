import {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  AttachmentBuilder,
} from 'discord.js';
import { Activity } from './client.js';

export interface FormattedMessage {
  embeds: EmbedBuilder[];
  components: ActionRowBuilder<ButtonBuilder>[];
  files: AttachmentBuilder[];
}

export class ActivityFormatter {
  formatActivity(activity: Activity, sessionId?: string): FormattedMessage {
    const embeds: EmbedBuilder[] = [];
    const components: ActionRowBuilder<ButtonBuilder>[] = [];
    const files: AttachmentBuilder[] = [];

    const baseEmbed = new EmbedBuilder()
      .setTimestamp(new Date(activity.createTime))
      .setFooter({ text: `Originator: ${activity.originator}` });

    if (activity.agentMessaged) {
      baseEmbed
        .setTitle('🤖 Agent Message')
        .setDescription(activity.agentMessaged.agentMessage)
        .setColor(0x3498db);
      embeds.push(baseEmbed);
    } else if (activity.userMessaged) {
      baseEmbed
        .setTitle('👤 User Message')
        .setDescription(activity.userMessaged.userMessage)
        .setColor(0x2ecc71);
      embeds.push(baseEmbed);
    } else if (activity.planGenerated) {
      baseEmbed
        .setTitle('📋 Plan Generated')
        .setDescription('A new plan has been generated.')
        .setColor(0xf39c12);
      const steps = activity.planGenerated.plan.steps
        .map((step, i) => `${i + 1}. ${step.title}: ${step.description}`)
        .join('\n');
      baseEmbed.addFields({ name: 'Steps', value: steps, inline: false });
      embeds.push(baseEmbed);

      const approveButton = new ButtonBuilder()
        .setCustomId(
          `approve_plan_${sessionId}_${activity.planGenerated.plan.id}`
        )
        .setLabel('Approve Plan')
        .setStyle(ButtonStyle.Success);

      const rejectButton = new ButtonBuilder()
        .setCustomId(
          `reject_plan_${sessionId}_${activity.planGenerated.plan.id}`
        )
        .setLabel('Reject Plan')
        .setStyle(ButtonStyle.Danger);

      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        approveButton,
        rejectButton
      );
      components.push(row);
    } else if (activity.planApproved) {
      baseEmbed
        .setTitle('✅ Plan Approved')
        .setDescription(
          `Plan ${activity.planApproved.planId} has been approved.`
        )
        .setColor(0x27ae60);
      embeds.push(baseEmbed);
    } else if (activity.progressUpdated) {
      baseEmbed
        .setTitle('📈 Progress Update')
        .setDescription(activity.progressUpdated.description)
        .setColor(0x9b59b6);
      embeds.push(baseEmbed);
    } else if (activity.sessionCompleted) {
      baseEmbed
        .setTitle('🎉 Session Completed')
        .setDescription('The session has been completed.')
        .setColor(0x27ae60);
      embeds.push(baseEmbed);
    } else if (activity.sessionFailed) {
      baseEmbed
        .setTitle('❌ Session Failed')
        .setDescription(`Reason: ${activity.sessionFailed.reason}`)
        .setColor(0xe74c3c);
      embeds.push(baseEmbed);
    } else {
      baseEmbed
        .setTitle('Activity')
        .setDescription(activity.description || 'Unknown activity')
        .setColor(0x95a5a6);
      embeds.push(baseEmbed);
    }

    if (activity.artifacts) {
      for (const artifact of activity.artifacts) {
        if (artifact.bashOutput) {
          const bashEmbed = new EmbedBuilder()
            .setTitle('Bash Output')
            .setDescription(
              `\`\`\`\n${artifact.bashOutput.command}\n${artifact.bashOutput.output}\nExit code: ${artifact.bashOutput.exitCode}\n\`\`\``
            )
            .setColor(0x34495e);
          embeds.push(bashEmbed);
        } else if (artifact.changeSet?.gitPatch) {
          const patch = artifact.changeSet.gitPatch.unidiffPatch;
          if (patch.length > 2000) {
            const attachment = new AttachmentBuilder(Buffer.from(patch), {
              name: 'patch.diff',
            });
            files.push(attachment);
            const patchEmbed = new EmbedBuilder()
              .setTitle('Git Patch')
              .setDescription(
                `Suggested commit: ${artifact.changeSet.gitPatch.suggestedCommitMessage}\nPatch attached as file.`
              )
              .setColor(0xe67e22);
            embeds.push(patchEmbed);
          } else {
            const patchEmbed = new EmbedBuilder()
              .setTitle('Git Patch')
              .setDescription(
                `Suggested commit: ${artifact.changeSet.gitPatch.suggestedCommitMessage}\n\`\`\`diff\n${patch}\n\`\`\``
              )
              .setColor(0xe67e22);
            embeds.push(patchEmbed);
          }
        } else if (artifact.media) {
          const mediaEmbed = new EmbedBuilder()
            .setTitle('Media')
            .setDescription(`Type: ${artifact.media.mimeType}`)
            .setColor(0x9b59b6);
          embeds.push(mediaEmbed);
          const attachment = new AttachmentBuilder(
            Buffer.from(artifact.media.data, 'base64'),
            {
              name: `media.${artifact.media.mimeType.split('/')[1]}`,
            }
          );
          files.push(attachment);
        } else if (artifact.changeSet) {
          const changeEmbed = new EmbedBuilder()
            .setTitle('Change Set')
            .setDescription(`Source: ${artifact.changeSet.source}`)
            .setColor(0x34495e);
          embeds.push(changeEmbed);
        }
      }
    }

    return { embeds, components, files };
  }
}
