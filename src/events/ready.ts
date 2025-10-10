import chalk from 'chalk';
import { Client } from 'discord.js';
import { readFileSync } from 'fs';
import { testGitHubMcpConnection } from '../utils/githubMcpTest.js';
const version = JSON.parse(readFileSync('./package.json', 'utf8')).version;

export default {
  event: 'clientReady',
  async execute(client: Client) {
    try {
      if (!client.user)
        return console.log(chalk.red('[LOGIN] Failed to login!'));

      console.log(
        chalk.yellow(
          `[LOGIN] logged in as ${client.user.tag} -> Version ${version}`
        )
      );

      // Set static activity for coding bot
      client.user.setActivity('coding agents', { type: 3 }); // Watching type

      // Test GitHub MCP connection on startup
      await testGitHubMcpConnection();
    } catch (error) {
      return console.log(error);
    }
  },
};
