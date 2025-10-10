import { SlashCommandBuilder } from '@discordjs/builders';
import { ChatInputCommandInteraction, Client } from 'discord.js';
import { inspect } from 'util';
import {
  createPermissionErrorEmbed,
  createInputErrorEmbed,
  createErrorEmbed,
} from '../../utils/embeds.js';

const commandID = 'eval';
export default {
  id: commandID,
  type: 'slashCommand',
  disabled: false,
  data: new SlashCommandBuilder()
    .addStringOption((option) =>
      option.setName('input').setDescription('The input to echo back')
    )
    .setName(commandID)
    .setDescription('Evaluate code'),
  async execute(client: Client, interaction: ChatInputCommandInteraction) {
    try {
      if (interaction.user.id !== process.env.BOT_OWNER)
        return interaction.reply({
          embeds: [createPermissionErrorEmbed('execute this command')],
          ephemeral: true,
        });
      try {
        const input = interaction.options.getString('input');
        if (!input)
          return interaction.reply({
            embeds: [
              createInputErrorEmbed('input', 'Please provide code to evaluate'),
            ],
            ephemeral: true,
          });

        const evaled = eval(input);
        const cleaned = await clean(evaled);

        await interaction.reply(`\`\`\`js\n${cleaned}\n\`\`\``);
      } catch (error) {
        await interaction.reply({
          embeds: [
            createErrorEmbed(
              `Evaluation failed: ${error instanceof Error ? error.message : 'Unknown error'}`
            ),
          ],
          ephemeral: true,
        });
      }
    } catch (error) {
      console.log(error);
    }
  },
};

const clean = async (text: string) => {
  if (text && text.constructor.name == 'Promise') text = await text;

  if (typeof text !== 'string') text = inspect(text, { depth: 1 });

  text = text
    .replace(/`/g, '`' + String.fromCharCode(8203))
    .replace(/@/g, '@' + String.fromCharCode(8203));
  return text;
};
