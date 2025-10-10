## Implementation Plan for Jules Integration - `/new` Command

### **Phase 1: Project Infrastructure Setup**

**1.1 Database Setup (Supabase + Prisma)**

- Install Supabase CLI and Prisma dependencies
- Create Prisma schema with tables:
  - `JulesSession` (sessionId, discordUserId, discordChannelId, discordMessageId, prompt, sourceRepo, branch, status, createdAt, updatedAt, guildName, channelName, channelDescription, contextMessages, suggestedAlternatives)
  - `SessionActivity` (activityId, sessionId, type, content, createTime)
- Set up Supabase project and connection
- Run migrations

**1.2 Configuration System**

- Create `src/config/bot.config.ts` for:
  - Jules API settings (base URL, timeout, retry logic)
  - AI SDK settings for GPT-4.1
  - Message context limits
  - Polling intervals for session updates
  - GitHub API settings (rate limits, timeouts)
- Update `.env.example` with required variables:
  - `JULES_API_KEY`
  - `DATABASE_URL` (Supabase connection)
  - `OPENAI_API_KEY` (for AI SDK)
  - `GITHUB_TOKEN` - Personal access token with `repo` scope
  - `GITHUB_USERNAME` - Bot owner's GitHub username

**1.3 Dependencies Installation**

- `@prisma/client` and `prisma`
- `@supabase/supabase-js`
- `ai` (Vercel AI SDK)
- `openai` (for GPT-4.1 via AI SDK)
- `axios` (for Jules API calls)
- `@octokit/rest` (GitHub API client)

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

**2.5 GitHub Activity Analysis Service**

**2.5.1 GitHub API Client (`src/services/github/client.ts`)**

- Authentication using Personal Access Token (with private repo access)
- API methods:
  - `getUserEvents(username)` - Get recent user activity (pushes, PRs, commits)
  - `getUserRepos(username, sort: 'updated')` - Get recently updated repos
  - `getRepoBranches(owner, repo)` - Get all branches for a repo
  - `getBranchDetails(owner, repo, branch)` - Get branch metadata and recent commits
  - `getRecentCommits(owner, repo, branch, limit)` - Get recent commit activity
- Rate limiting handling
- Private repository support

**2.5.2 Context Analyzer (`src/services/context/analyzer.ts`)**

- Use AI SDK with GPT-4.1 to analyze:
  - Discord guild name, channel name, and description
  - N previous messages from channel
  - User's task description
  - GitHub activity data (recent repos, branches, commits)
  - Branch purposes (inferred from commit messages and branch names)
- Generate structured suggestion with confidence score
- Return top 3 repo/branch combinations with reasoning

**2.5.3 Suggestion Formatter (`src/services/context/formatter.ts`)**

- Format GPT-4.1 suggestions into Discord embed
- Include:
  - Primary suggestion with confidence reasoning
  - Alternative suggestions (if confidence < 90%)
  - Branch activity summary (last commit, age, commit count)
  - Why this was chosen based on context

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
  - `task` (required, string) - Task description
  - `context_messages` (optional, integer, default: 20) - Messages to include for context
  - `auto_approve` (optional, boolean, default: true) - Auto-approve Jules plans
  - `auto_pr` (optional, boolean, default: true) - Auto-create PR
- Execution flow:
  1. Defer reply (processing will take time)
  2. Validate user permissions (owner only)
  3. Gather context data:
     - Guild name, channel name, description
     - Fetch N previous messages from channel
     - User's task description
  4. Fetch GitHub activity:
     - Get user's recently updated repos (last 30 days)
     - For each active repo, get branch list
     - For each branch, get recent commit activity
     - Compile activity summary
  5. AI Analysis:
     - Send all context to GPT-4.1 with specialized prompt
     - Request structured suggestion (repo, branch, reasoning, confidence, alternatives)
  6. Present confirmation:
     - Create rich embed showing:
       - Suggested repo/branch with reasoning
       - Branch activity (last commit, age, commits)
       - Alternative suggestions (if any)
     - Add interactive components:
       - ✅ **Approve** button
       - ❌ **Deny** button
       - 🔄 **Suggest Alternative** button (opens modal for custom input)
     - Store interaction in memory/DB for handling response
  7. Wait for user response (timeout: 5 minutes)
  8. On approval:
     - Validate repo exists in Jules sources
     - Create Jules session with selected repo/branch
     - Store in database with full context
     - Reply with session started embed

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

**5.1 Repo/Branch Confirmation Handlers (`src/interactions/repoConfirmation.ts`)**

- **Approve button:**
  - Proceed with suggested repo/branch
  - Create Jules session
  - Update message to show "Creating session..."

- **Deny button:**
  - Cancel operation
  - Update message to show "Cancelled"
  - Delete interaction after 10 seconds

- **Suggest Alternative button:**
  - Open modal with fields:
    - Repository (string input, pre-filled with top suggestion)
    - Branch (string input, pre-filled with top suggestion)
    - Reason (optional, string input)
  - On submission:
    - Validate repo exists in Jules sources
    - Validate branch exists
    - Create session with custom inputs
    - Store custom choice for future learning (optional)

**5.2 Plan Approval Buttons**

- Create button components for plan approval
- Handler in `src/interactions/button.ts` or separate file
- Call Jules approvePlan API

**5.3 Session Action Buttons**

- View in Jules Web UI
- Cancel session
- Refresh status

### **Phase 6: Real-Time Session Monitoring**

**6.1 Long Polling Monitor (`src/services/jules/longPollMonitor.ts`)**

- Implement LongPollMonitor class for near real-time session updates
- Adaptive polling intervals based on session activity (2-15 seconds)
- Maintain HTTP connections to efficiently check for new activities
- Process and format activities for Discord in real-time
- Handle session completion/failure notifications
- Automatic cleanup when sessions end
- Error recovery with exponential backoff

**6.2 Session Lifecycle Management**

- Start long polling immediately when session is created (in `/new` command)
- Track polling state in database alongside session records
- Graceful shutdown of polling connections on session completion
- Concurrent session monitoring with connection limits
- Memory management for polling state and activity tracking

**6.3 Configuration Updates (added to Phase 1)**

- Add long polling configuration to `bot.config.ts`:
  - `initialPollDelay: 2000ms` - Fast polling for new sessions
  - `activePollDelay: 3000ms` - Responsive polling for active sessions
  - `moderatePollDelay: 8000ms` - Moderate polling for idle sessions
  - `idlePollDelay: 15000ms` - Slow polling for very idle sessions
  - `errorRetryDelay: 5000ms` - Delay before retrying failed polls
  - `maxConcurrentPolls: 50` - Limit concurrent long polling connections

### **Phase 7: Interactive Components**

**7.1 Repo/Branch Confirmation Handlers (`src/interactions/repoConfirmation.ts`)**

- **Approve button:**
  - Proceed with suggested repo/branch
  - Create Jules session and start long polling
  - Update message to show "Creating session..."

- **Deny button:**
  - Cancel operation
  - Update message to show "Cancelled"
  - Delete interaction after 10 seconds

- **Suggest Alternative button:**
  - Open modal with fields:
    - Repository (string input, pre-filled with top suggestion)
    - Branch (string input, pre-filled with top suggestion)
    - Reason (optional, string input)
  - On submission:
    - Validate repo exists in Jules sources
    - Validate branch exists
    - Create session with custom inputs and start long polling
    - Store custom choice for future learning (optional)

**7.2 Plan Approval Buttons**

- Create button components for plan approval
- Handler in `src/interactions/button.ts` or separate file
- Call Jules approvePlan API

**7.3 Session Action Buttons**

- View in Jules Web UI
- Cancel session (stop long polling)
- Refresh status (manual poll)

### **Phase 8: Utilities & Helpers**

**8.1 Embed Builders (`src/utils/embeds.ts`)**

- Session started embed
- Activity update embeds
- Error embeds
- Completion/PR embeds

**8.2 Permission Checks (`src/utils/permissions.ts`)**

- Verify user is bot owner
- Role-based access if expanded later

**8.3 Validators (`src/utils/validators.ts`)**

- Validate repo format
- Validate session IDs
- Validate message counts

**8.4 AI Prompt Templates (`src/prompts/repoAnalysis.ts`)**

- Context Analysis Prompt for GPT-4.1
- Template system for consistent prompt structure
- Specialized prompts and prompt exerpts based on inputs and needs. (ex: repo/branch analysis, prompt building, etc.)

### **Phase 9: Error Handling & Logging**

**9.1 Enhanced Logging**

- Add logging library (pino)
- Log all API calls
- Log session lifecycle events
- Log long polling connection states
- Error tracking with correlation IDs
- Understanding that logs are not always looked at, so critical errors should be DMd to the owner in a nice format with information.

**9.2 Error Recovery**

- Retry logic for Jules API
- Long polling connection recovery
- Graceful degradation when polling fails
- User-friendly error messages
- Circuit breaker pattern for API failures

### **Phase 10: Testing & Quality Assurance**

1. Test GitHub API integration independently
2. Test GPT-4.1 context analysis with various scenarios
3. Test Jules API integration independently
4. Test long polling monitor functionality
5. Test prompt building with various contexts
6. Test Discord message fetching edge cases
7. Test interactive confirmation flow (approve/deny/alternative)
8. Test session lifecycle (create → long poll → complete)
9. Test polling error recovery and reconnection
10. Test concurrent session monitoring limits
11. Build and lint checks

### **Important Notes**

- **Zero configuration needed** - No default repos, fully context-aware
- **GitHub token required** - Must have `repo` scope for private access
- **GPT-4.1 powered** - Intelligent matching based on full context
- **User control** - Always confirm before creating sessions
- **Learning potential** - Track user overrides to improve suggestions (future enhancement)
- **Timeout handling** - 5-minute window for confirmation, then cancel
- **No web API needed** - Jules API is RESTful, no webhooks required, long polling-based
- **Self-hosted focus** - Owner-only commands, single user design
- **Database required** - Need to track session → Discord channel mapping for updates
- **AI SDK integration** - GPT-4.1 for intelligent prompt crafting from context
- **Real-time monitoring** - Long polling provides near real-time session updates to Discord

### **Implementation Order**

1. Infrastructure (DB schema changes, dependencies, long polling config)
2. GitHub API client implementation
3. Context analyzer with GPT-4.1
4. Long polling monitor implementation
5. Basic `/new` command with context gathering
6. AI-powered suggestion system
7. Interactive confirmation UI (buttons + modal)
8. Jules session creation with long polling startup
9. Additional commands and polish
10. Error handling and logging
11. Testing and quality assurance

This plan creates a complete system where users can trigger coding tasks from Discord, have AI intelligently suggest the most appropriate repository and branch based on full context analysis, confirm selections interactively, monitor progress automatically, and get notified of completion/PRs - all through a self-hosted Discord bot with zero configuration required.
