import chalk from "chalk";
import { Client } from "discord.js";
import fs from "fs";

async function loadInteractions(folderPath: string, client: Client) {
  try {
    const files = fs.readdirSync(folderPath);

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const filePath = folderPath + "/" + file;
      const stats = fs.statSync(filePath);

      if (stats.isDirectory()) {
        await loadInteractions(filePath, client);
      } else {
        const interactionPath = "." + filePath;
        const interaction = await import(`../${interactionPath}?${Date.now()}`);

        if (interaction.default.disabled === true) return;

        client.interaction.set(
          `${interaction.default.type}-${interaction.default.id}`,
          interaction.default
        );
        console.log(
          chalk.greenBright(
            `[${interaction.default.type.toUpperCase()}] Successfully Loaded ${chalk.yellow(
              file
            )} ${chalk.yellow(interaction.default.id)}`
          )
        );
      }
    }
  } catch (err) {
    console.error(err);
  }
}

export default loadInteractions;
