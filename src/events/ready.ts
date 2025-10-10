import chalk from 'chalk';
import { Client } from 'discord.js';
import { readFileSync } from 'fs';
import { verifyCopilotCliSetup } from '../utils/validators.js';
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

      // Verify Copilot CLI setup
      console.log('🔧 Verifying GitHub Copilot CLI setup...');
      const copilotVerification = await verifyCopilotCliSetup();

      if (!copilotVerification.success) {
        console.error(
          chalk.red('❌ Copilot CLI verification failed:'),
          copilotVerification.error
        );
        console.error(
          chalk.red(
            '🔧 Please ensure GitHub Copilot CLI is properly installed and patched'
          )
        );
        console.error(
          chalk.red('🔧 Run: pnpm install && node scripts/patch-copilot-cli.js')
        );
        console.error(
          chalk.red('🔧 Make sure GITHUB_TOKEN environment variable is set')
        );
        process.exit(1);
      }

      // Set static activity for coding bot
      client.user.setActivity('coding agents', { type: 3 }); // Watching type
    } catch (error) {
      console.error(chalk.red('❌ Error during bot startup:'), error);
      process.exit(1);
    }
  },
};
