import { SlashCommandBuilder } from '@discordjs/builders';
import chalk from 'chalk';
import { ChatInputCommandInteraction, Client } from 'discord.js';

import registerApplicationCommands from '@/handlers/application.js';
import loadInteractions from '@/handlers/interactions.js';
import {
  createPermissionErrorEmbed,
  createCompletionEmbed,
} from '../../utils/embeds.js';

const commandID = 'reload';
export default {
  id: commandID,
  type: 'slashCommand',
  disabled: false,
  data: new SlashCommandBuilder()
    .setName(commandID)
    .setDescription('Reloads all interactions'),
  async execute(client: Client, interaction: ChatInputCommandInteraction) {
    if (interaction.user.id !== process.env.BOT_OWNER)
      return interaction.reply({
        embeds: [createPermissionErrorEmbed('reload the bot')],
        ephemeral: true,
      });

    console.log(chalk.red('[RELOAD] ') + chalk.yellow('Reloading...'));

    client.interaction.clear();

    await loadInteractions('./dist/interactions', client);
    await registerApplicationCommands(client);

    await interaction.reply({
      embeds: [
        createCompletionEmbed(
          'Reload Complete',
          'All interactions have been successfully reloaded.'
        ),
      ],
    });
  },
};
