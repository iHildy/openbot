import { config } from 'dotenv';

config();

import registerApplicationCommands from '@/handlers/application.js';
import { loadCronJobs } from '@/handlers/cronjobs.js';
import loadEvents from '@/handlers/events.js';
import loadInteractions from '@/handlers/interactions.js';
import { Client, Collection, GatewayIntentBits } from 'discord.js';

import { PollingManager } from './services/jules/pollingManager.js';

declare module 'discord.js' {
  interface Client {
    interaction: Collection<string, object>;
    pollingManager: PollingManager;
  }
}

const client = new Client({
  intents: [
    //GatewayIntentBits.MessageContent, // Disabled due to the fact that "old" message commands are not the standard anymore
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildIntegrations,
    GatewayIntentBits.GuildPresences,
    GatewayIntentBits.GuildMessageTyping,
    GatewayIntentBits.DirectMessages,
  ],
  allowedMentions: {
    repliedUser: true, // This will allow the bot to ping the user who used the command
  },
});

client.interaction = new Collection();
client.pollingManager = new PollingManager(client);

await loadEvents(client);
await loadInteractions('./dist/interactions', client);

await client.login(process.env.BOT_TOKEN!);
await loadCronJobs('./dist/cron', client);
await registerApplicationCommands(client);

// Resume polling for active sessions
await client.pollingManager.resumeActiveSessions();

process.on('uncaughtException', function (err) {
  console.error(err);
});

process.on('SIGINT', async () => {
  console.log('Received SIGINT, shutting down gracefully...');
  await client.pollingManager.shutdown();
  client.destroy();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('Received SIGTERM, shutting down gracefully...');
  await client.pollingManager.shutdown();
  client.destroy();
  process.exit(0);
});
