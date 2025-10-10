# openbot

A Discord bot for interacting with coding agents like opencode and more

#### Purpose:

When working with clients over Discord, they of course request changes. But I'm always working on another task. I'd like a way to trigger an agent to create a first draft that I can pick up later.

#### First goal:

A /new command that takes in params like the base task prompt, how many messages of the conversation for context, repo (with a default somehow), and branch to start from. These params will be sent to a small model to craft the task prompt and conversation context into a final prompt for the agent.

#### Agents:

I named it openbot in reference to [opencode](https://opencode.ai/), but I'll be starting with the [Google Jules API](https://developers.google.com/jules/api), as it will be much quicker to get started due to its built-in features. In the future, I want to support the opencode server, Cursor background agents, Codex Cloud, etc.

## How it Works

The `/new` command analyzes the last 20 messages (configurable) for context, uses a patched version of GitHub Copilot CLI to interact with your GitHub account for free using GPT-4.1, identifies the repository the task likely relates to, and rewords the context into an optimized prompt for the coding agent.
If confidence is below 90%, the bot prompts for repo confirmation. Upon approval, it creates a Google Jules session and sends (configurable) real-time updates including:

- Agent messages and responses
- Plan generation with approval/rejection buttons
- Progress updates and status changes
- Bash command outputs and git patches
- Session completion or failure notifications

## Docker Deployment

This project includes Docker support for deployment. I deploy it to Coolify.
**Step by step guide:**

1. Create a project on Coolify linked to this repo.
2. Create a bot on the Discord developer portal.
3. Create a GitHub fine-grained personal access token with the "Copilot Requests" scope.
4. Create a Google Jules API key.
5. Copy your Discord user ID.
6. Set the environment variables in Coolify (see .env.example).

## Local Development

This project uses Supabase CLI for local development to provide a local PostgreSQL database. Note that the bot connects directly to PostgreSQL (not using Supabase SDKs).

**Step by step guide:**

1. Follow the same steps as the Docker Deployment to create the environment variables.
2. Start local Supabase with `npm supabase start` (use `npm supabase stop` to stop it later)
3. Run the bot with `npm run dev`

### Odd Details

#### Patched Copilot CLI

It utilzises a patched version of GitHub Copilot CLI to interact with your GitHub account for free using GPT-4.1, normally only premium models are in the CLI.
The patch is located in `scripts/patch-copilot-cli.js`. Which runs after `npm install`, and is checked during every startup.
Thanks to meregoodsamaritan for the idea from this [issue](https://github.com/github/copilot-cli/issues/32#issuecomment-3388354831).
For safety the cli package version is locked to 0.0.338. For some reason this version cannot be started with `pnpm` so I'm using `npm` for this project.

#### Inspiration

Before starting this, I did some research and found [remorses/kimaki](https://github.com/remorses/kimaki), which already uses opencode but isn't quite the implementation I had envisioned.
And I'm using [this](https://github.com/MastiDev/Discord.js-Advanced-Command-Handler) Discord bot template. It's a bit overkill, but I'll grow into it eventually.
