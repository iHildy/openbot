# openbot

A Discord bot for interacting with coding agents like opencode and more

Purpose:
When working with clients over Discord, they of course request changes. But I'm always working on another task. I'd like a way to trigger an agent to create a first draft that I can pick up later.

First goal:
A /new command that takes in params like the base task prompt, how many messages of the conversation for context, repo (with a default somehow), and branch to start from. These params will be sent to a small model to craft the task prompt and conversation context into a final prompt for the agent.

Agents:
I named it openbot in reference to [opencode](https://opencode.ai/), but I'll be starting with the [Google Jules API](https://developers.google.com/jules/api), as it will be much quicker to get started due to its built-in features. In the future, I want to support the opencode server, Cursor background agents, Codex Cloud, etc.

Inspiration:
Before starting this, I did some research and found [remorses/kimaki](https://github.com/remorses/kimaki), which already uses opencode but isn't quite the implementation I had envisioned.
And I'm using [this](https://github.com/MastiDev/Discord.js-Advanced-Command-Handler) Discord bot template. It's a bit overkill, but I'll grow into it eventually.

..and yes i'll be using ai to help me develop this. i don't have all the time in the world!

## Docker Deployment (Coolify)

This project includes Docker support for deployment on Coolify.

### Environment Variables

The following environment variables need to be configured in Coolify:

#### Required

- `BOT_TOKEN` - Discord bot token
- `DATABASE_URL` - PostgreSQL connection string
- `POSTGRES_USER` - PostgreSQL username
- `POSTGRES_PASSWORD` - PostgreSQL password

#### Optional

- `GITHUB_TOKEN` - GitHub API token for repository access
- `JULES_API_KEY` - Google Jules API key
- `OPENAI_API_KEY` - OpenAI API key
- `POSTGRES_DB` - PostgreSQL database name (defaults to 'openbot')

### Local Development with Supabase

This project uses Supabase CLI for local development to provide a local PostgreSQL database. While the application connects directly to PostgreSQL (not using Supabase client libraries), the CLI provides convenient database management:

```bash
# Start local Supabase (includes PostgreSQL, auth, etc.)
pnpm supabase start

# View Supabase Studio (database UI)
pnpm supabase studio

# Stop local Supabase
pnpm supabase stop
```

The application connects to the local Supabase database via `DATABASE_URL` pointing to `postgresql://postgres:postgres@localhost:54322/postgres`.

### Building and Running

The Docker setup includes:

- Multi-stage build for optimized images
- Automatic database migrations on startup
- PostgreSQL database service
- Proper signal handling and health checks

#### Available Commands

- `pnpm docker:build` - Build the Docker images
- `pnpm docker:up` - Start the containers in detached mode
- `pnpm docker:stop` - Stop the running containers
- `pnpm docker:down` - Stop and remove containers (keeps volumes)
- `pnpm docker:destroy` - Stop containers and remove volumes/orphaned containers
- `pnpm docker:logs` - View container logs
- `pnpm docker:restart` - Restart the containers

#### Quick Start

To build and run locally:

```bash
pnpm docker:build
pnpm docker:up
```

To stop and clean up:

```bash
pnpm docker:stop
pnpm docker:destroy  # Removes all data - use with caution!
```
