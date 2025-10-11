import { Client, EmbedBuilder, TextChannel } from 'discord.js';
import { logger } from '../../utils/logger.js';
import { shouldSendActivity } from '../../utils/validators.js';
import {
  prisma,
  storeActivity,
  updateSessionStatus,
} from '../database/prisma.js';
import { JulesClient } from './client.js';
import { ActivityFormatter } from './formatters.js';

let julesClient: JulesClient | null = null;
const formatter = new ActivityFormatter();

function getJulesClient(): JulesClient {
  if (!julesClient) {
    julesClient = new JulesClient();
  }
  return julesClient;
}

export async function monitorSessions(client: Client) {
  try {
    const julesClient = getJulesClient();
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
      if (session.pollingActive) {
        logger.debug(
          { sessionId: session.sessionId },
          'Skipping monitor pass because dedicated polling is active'
        );
        continue;
      }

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

            // Check if this activity type should be sent to Discord
            if (shouldSendActivity(activity)) {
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
        }
      } catch (error) {
        // Check if the session was deleted (404 error)
        if (
          error instanceof Error &&
          'status' in error &&
          error.status === 404
        ) {
          logger.info(
            { sessionId: session.sessionId },
            'Session deleted from Jules API, marking as failed'
          );

          await updateSessionStatus(session.sessionId, 'failed');

          const embed = new EmbedBuilder()
            .setTitle('Session Deleted')
            .setDescription('The session was deleted from the Jules API.')
            .setColor(0xe74c3c);

          try {
            const channel = (await client.channels.fetch(
              session.discordChannelId
            )) as TextChannel;
            if (channel) {
              await channel.send({ embeds: [embed] });
            }
          } catch (channelError) {
            logger.error(
              { sessionId: session.sessionId, channelError },
              'Failed to send session deleted message'
            );
          }
        } else {
          logger.error(
            {
              sessionId: session.sessionId,
              error: error instanceof Error ? error.message : 'Unknown error',
            },
            'Error monitoring session'
          );
        }
      }
    }
  } catch (error) {
    logger.error(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      'Error in monitorSessions'
    );
  }
}
