import { Client, EmbedBuilder, TextChannel } from 'discord.js';
import { JulesClient } from './client.js';
import {
  prisma,
  updateSessionStatus,
  storeActivity,
} from '../database/prisma.js';
import { ActivityFormatter } from './formatters.js';

const julesClient = new JulesClient();
const formatter = new ActivityFormatter();

export async function monitorSessions(client: Client) {
  try {
    const activeSessions = await prisma.julesSession.findMany({
      where: {
        status: {
          notIn: ['completed', 'failed'],
        },
      },
    });

    for (const session of activeSessions) {
      try {
        const julesSession = await julesClient.getSession(session.sessionId);

        if (
          julesSession.state === 'COMPLETED' ||
          julesSession.state === 'FAILED'
        ) {
          await updateSessionStatus(
            session.sessionId,
            julesSession.state.toLowerCase()
          );

          const embed = new EmbedBuilder()
            .setTitle(`Session ${julesSession.state}`)
            .setDescription(
              julesSession.state === 'FAILED'
                ? 'Session failed.'
                : 'Session completed successfully'
            )
            .setColor(julesSession.state === 'COMPLETED' ? 0x27ae60 : 0xe74c3c);

          const channel = (await client.channels.fetch(
            session.discordChannelId
          )) as TextChannel;
          if (channel) {
            await channel.send({ embeds: [embed] });
          }
          continue;
        }

        const activities = await julesClient.listActivities(session.sessionId);

        for (const activity of activities) {
          const existing = await prisma.sessionActivity.findUnique({
            where: { activityId: activity.id },
          });

          if (!existing) {
            await storeActivity(
              session.sessionId,
              activity.originator,
              JSON.stringify(activity)
            );

            const formatted = formatter.formatActivity(
              activity,
              session.sessionId
            );

            const channel = (await client.channels.fetch(
              session.discordChannelId
            )) as TextChannel;
            if (channel) {
              await channel.send({
                embeds: formatted.embeds,
                components: formatted.components,
                files: formatted.files,
              });
            }
          }
        }
      } catch (error) {
        console.error(`Error monitoring session ${session.sessionId}:`, error);
      }
    }
  } catch (error) {
    console.error('Error in monitorSessions:', error);
  }
}
