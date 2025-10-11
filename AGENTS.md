# Project: openbot - a discord bot for interacting with coding agents

## Agent Goal

This project is a Discord bot built with `discord.js` for interacting with ai coding agents like opencode and more.

## Code style

- TypeScript strict mode
- Expert level code quality and readability
- DRY principles (search for funtions to use instead of creating new ones, and storing functions that may be used multiple times in a separate file)
- Use the newest Discord.js v14 features and syntax (search for up to date docs)
- Use functional patterns where possible
- Minimal comments
- Future proofing in mind but not at the expense of excess complexity

## Project Structure

- `index.ts`: Main entry point for the bot.
- `interactions/slashCommands`: Directory for command files.
- `handlers/`: Directory for loader/utility functions.
- `events/`: Directory for Discord.js event listeners.
- `cron/`: Directory for cron jobs.

## Task-specific Instructions

**For creating a new slash command:**

1.  Add a new file to the `interactions/slashCommands/` directory.
2.  Use the `/interactions` files in conjunction with `@discordjs/builders` to create the command data and interface.
3.  Implement the `execute` function for the command logic.
4.  Define access level of the command (admin, user, role, etc.)
5.  Ensure the command is properly registered with Discord's API by running the deployment script.

## General Instructions

- Don't create documentation files unless specified by the user.
- When installing dependencies, use `npm install` with the `@latest` tag on each dependency.
- Prefer using `npm` over `pnpm or yarn`, this includes prefering `npx` over `pnpx`.
- Don't run `npm run format` unless it's specified by the user, it will NOT fix the code.

**For handling a new bot event:**

1.  Use or create new files in the `/events` directory in conjunction with `discord.js` to create the event handler and interface.
2.  Implement the handler using `client.on(Events.YourEventName, ...)`.

**For testing a feature after making significant changes:**

- Ensure the bot is builds successfully with `npm build`.

### Enviorment

- Production is deployed on Coolify with a Docker container.
- Development is done on a local machine with `npm dev` (likely already running, don't run it again).
