import { Client } from 'discord.js';
import { monitorSessions } from '../services/jules/monitor.js';

export default {
  cron: '*/30 * * * * *',
  async execute(client: Client) {
    await monitorSessions(client);
  },
};
