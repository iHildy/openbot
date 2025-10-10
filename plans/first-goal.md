## Implementation Plan for Jules Integration - `/new` Command

### **Phase 1: Project Infrastructure Setup**

**1.1 Database Setup (Supabase + Prisma)**

- Install Supabase CLI and Prisma dependencies
- Create Prisma schema with tables:
  - `JulesSession` (sessionId, discordUserId, discordChannelId, discordMessageId, prompt, sourceRepo, branch, status, createdAt, updatedAt)
  - `SessionActivity` (activityId, sessionId, type, content, createTime)
  - `UserConfig` (userId, defaultRepo, defaultBranch, preferences)
- Set up Supabase project and connection
- Run migrations

**1.2 Configuration System**

- Create `src/config/bot.config.ts` for:
  - Default repositories and branches
  - Jules API settings (base URL, timeout, retry logic)
  - AI SDK settings for GPT-4.1
  - Message context limits
  - Polling intervals for session updates
- Update `.env.example` with required variables:
  - `JULES_API_KEY`
  - `DATABASE_URL` (Supabase connection)
  - `OPENAI_API_KEY` (for AI SDK)
  - `DEFAULT_REPO`
  - `DEFAULT_BRANCH`

**1.3 Dependencies Installation**

- `@prisma/client` and `prisma`
- `@supabase/supabase-js`
- `ai` (Vercel AI SDK)
- `openai` (for GPT-4.1 via AI SDK)
- `axios` (for Jules API calls)

**1.4 Development Scripts**

- Add `"dev": "tsx watch src/index.ts"` to package.json
- Add `tsx` as dev dependency

### **Phase 2: Core Services**

**2.1 Jules API Client (`src/services/jules/client.ts`)**

- Authentication headers setup
- API methods:
  - `listSources()` - Get available GitHub repos
  - `createSession(prompt, source, branch, options)` - Start new session
  - `getSession(sessionId)` - Get session status
  - `listActivities(sessionId)` - Get session activities
  - `sendMessage(sessionId, message)` - Send follow-up messages
  - `approvePlan(sessionId)` - Approve plans if needed
- Error handling and retry logic
- Rate limiting consideration

**2.2 Prompt Engineering Service (`src/services/prompt/builder.ts`)**

- Use AI SDK with GPT-4.1 to:
  - Take base task prompt from user
  - Fetch N previous messages from Discord channel
  - Analyze conversation context
  - Generate optimized Jules prompt
- Template system for consistent prompt structure
- Context window management

**2.3 Database Service (`src/services/database/prisma.ts`)**

- Prisma client initialization
- Helper functions for:
  - Creating session records
  - Updating session status
  - Storing activities
  - Querying user preferences

**2.4 Discord Message Fetcher (`src/services/discord/messageContext.ts`)**

- Fetch N previous messages from channel
- Filter and format messages for context
- Handle attachments/embeds if needed

### **Phase 3: Session Management**

**3.1 Session Monitor (`src/services/jules/monitor.ts`)**

- Background polling system using cron job
- Check active sessions for updates
- Fetch new activities
- Post updates to Discord channels
- Handle session completion/failure
- Update database with activity history

**3.2 Activity Formatter (`src/services/jules/formatters.ts`)**

- Format different activity types for Discord:
  - Plans (with approval buttons if needed)
  - Progress updates
  - Agent messages
  - Code patches (as file attachments or snippets)
  - PR links when created
  - Failures with error details

### **Phase 4: Discord Commands**

**4.1 `/new` Command (`src/interactions/slashCommands/new.ts`)**

- Parameters:
  - `task` (required, string) - Base task description
  - `context_messages` (optional, integer, default: 10) - How many messages to include
  - `repo` (optional, string) - Override default repo
  - `branch` (optional, string, default: "main") - Starting branch
  - `auto_approve` (optional, boolean, default: true) - Auto-approve plans
  - `auto_pr` (optional, boolean, default: true) - Auto-create PR
- Execution flow:
  1. Defer reply (this will take time)
  2. Validate user permissions (owner only for self-hosted)
  3. Fetch context messages from channel
  4. Call prompt builder with task + context
  5. Validate repo exists in Jules sources
  6. Create Jules session
  7. Store in database
  8. Reply with session started embed
  9. Return session tracking message

**4.2 `/sessions` Command (`src/interactions/slashCommands/sessions.ts`)**

- List user's active/recent sessions
- Show status and links to Jules web UI
- Option to filter by status

**4.3 `/status` Command (`src/interactions/slashCommands/status.ts`)**

- Check specific session status
- Show recent activities
- Option to refresh

**4.4 `/message` Command (`src/interactions/slashCommands/message.ts`)**

- Send follow-up message to active session
- Parameters:
  - `session` (required, autocomplete) - Session ID
  - `message` (required, string) - Message to send

### **Phase 5: Interactive Components**

**5.1 Plan Approval Buttons**

- Create button components for plan approval
- Handler in `src/interactions/button.ts` or separate file
- Call Jules approvePlan API

**5.2 Session Action Buttons**

- View in Jules Web UI
- Cancel session
- Refresh status

### **Phase 6: Cron Jobs**

**6.1 Session Polling (`src/cron/sessionMonitor.ts`)**

- Run every 30-60 seconds
- Check all active sessions
- Fetch new activities
- Post updates to Discord
- Update database
- Handle completions/failures

### **Phase 7: Utilities & Helpers**

**7.1 Embed Builders (`src/utils/embeds.ts`)**

- Session started embed
- Activity update embeds
- Error embeds
- Completion/PR embeds

**7.2 Permission Checks (`src/utils/permissions.ts`)**

- Verify user is bot owner
- Role-based access if expanded later

**7.3 Validators (`src/utils/validators.ts`)**

- Validate repo format
- Validate session IDs
- Validate message counts

### **Phase 8: Error Handling & Logging**

**8.1 Enhanced Logging**

- Add logging library (winston/pino)
- Log all API calls
- Log session lifecycle events
- Error tracking

**8.2 Error Recovery**

- Retry logic for Jules API
- Graceful degradation
- User-friendly error messages

### **Testing & Quality Assurance**

1. Test Jules API integration independently
2. Test prompt building with various contexts
3. Test Discord message fetching edge cases
4. Test session lifecycle (create → monitor → complete)
5. Test error scenarios (API failures, invalid repos, etc.)
6. Build and lint checks

### **Important Notes**

- **No web API needed** - Jules API is RESTful, no webhooks required, polling-based
- **Self-hosted focus** - Owner-only commands, single user design
- **Config-first** - Use `bot.config.ts` for easy self-hoster configuration
- **Database required** - Need to track session → Discord channel mapping for updates
- **AI SDK integration** - GPT-4.1 for intelligent prompt crafting from context
- **Session monitoring** - Critical cron job to poll Jules and post updates to Discord

### **Implementation Order**

1. Infrastructure (DB, config, dependencies)
2. Jules API client
3. Basic `/new` command (without AI prompt building)
4. Session monitoring cron
5. Activity formatting and Discord updates
6. AI SDK prompt builder integration
7. Additional commands (sessions, status, message)
8. Interactive components (buttons)
9. Polish, error handling, logging

This plan creates a complete system where users can trigger coding tasks from Discord, have AI optimize the prompt with conversation context, monitor progress automatically, and get notified of completion/PRs - all through a self-hosted Discord bot.
