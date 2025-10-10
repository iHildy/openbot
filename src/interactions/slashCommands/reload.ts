import { EmbedBuilder, SlashCommandBuilder } from '@discordjs/builders';
import chalk from 'chalk';
import { ChatInputCommandInteraction, Client } from 'discord.js';

import registerApplicationCommands from '@/handlers/application.js';
import loadInteractions from '@/handlers/interactions.js';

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
      return interaction.reply(
        'You do not have the permission to use this command!'
      );

    console.log(chalk.red('[RELOAD] ') + chalk.yellow('Reloading...'));

    client.interaction.clear();

    await loadInteractions('./dist/interactions', client);
    await registerApplicationCommands(client);

    const embed = new EmbedBuilder();
    embed.setTitle('Successfully reloaded!');
    await interaction.reply({ embeds: [embed] });
  },
};
