import { Client, EmbedBuilder, TextChannel } from 'discord.js';
import { JulesClient } from './client.js';
import {
  prisma,
  updateSessionStatus,
  storeActivity,
} from '../database/prisma.js';
import { ActivityFormatter } from './formatters.js';
import { logger } from '../../utils/logger.js';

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

    logger.info(
      { sessionCount: activeSessions.length },
      'Monitoring active sessions'
    );

    for (const session of activeSessions) {
      try {
        const julesSession = await julesClient.getSession(session.sessionId);

        if (
          julesSession.state === 'COMPLETED' ||
          julesSession.state === 'FAILED'
        ) {
          logger.info(
            { sessionId: session.sessionId, state: julesSession.state },
            'Session completed or failed'
          );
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
            logger.info(
              {
                sessionId: session.sessionId,
                activityId: activity.id,
                type: activity.originator,
              },
              'Storing new activity'
            );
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
        logger.error(
          {
            sessionId: session.sessionId,
            error: error instanceof Error ? error.message : 'Unknown error',
          },
          'Error monitoring session'
        );
      }
    }
  } catch (error) {
    logger.error(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      'Error in monitorSessions'
    );
  }
}
