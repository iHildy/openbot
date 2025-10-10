# Replace AI SDK and MCP with GitHub Copilot CLI

## Overview

Remove `@ai-sdk/openai`, `@modelcontextprotocol/sdk`, and `ai` package dependencies. Replace all AI functionality with GitHub Copilot CLI running in programmatic mode (`-p` flag) using the `gpt-4.1` model via automatic patching.

## Key Changes

### 1. Add Copilot CLI Dependency & Patch Script

- Install `@github/copilot` as a local dependency via `pnpm add @github/copilot@latest`
- Create `scripts/patch-copilot-cli.js` to automatically patch the CLI's `index.js` to add `gpt-4.1` model support
- Add postinstall script to `package.json` that runs the patch script
- Update `.gitignore` to track the patched file (remove from ignore if needed)

### 2. Create Copilot CLI Service

- Create `src/services/copilot/cli.ts` service that:
  - Executes Copilot CLI in programmatic mode using child_process
  - Configures model to `gpt-4.1` via config file or environment variable
  - Uses `--allow-all-tools` flag for headless operation
  - Handles stdout/stderr parsing and error handling
  - Provides typed response parsing (JSON extraction from CLI output)

### 3. Replace AI SDK Usage in Files

**Files to modify:**

- `src/interactions/slashCommands/new.ts` (lines 1-4, 110-217)
- `src/services/context/analyzer.ts` (lines 1-3, 44-81)
- `src/services/prompt/builder.ts` (lines 1-2, 22-50)
- `src/utils/githubMcpTest.ts` (entire file - delete or repurpose)

**Changes:**

- Remove MCP client initialization and tool retrieval
- Remove AI SDK `generateText` and `generateObject` calls
- Replace with Copilot CLI service calls passing prompts
- Update prompt formatting to work with CLI's response format
- Add JSON extraction logic since CLI may return formatted output

### 4. Update Package Dependencies

- Remove from `package.json`: `@ai-sdk/openai`, `@modelcontextprotocol/sdk`, `ai`, `openai`
- Keep dependencies: `@octokit/rest` (still used for GitHub API), `chalk`, `zod`
- Add: `@github/copilot` (local install)

### 5. Docker Configuration Updates

- Update `Dockerfile` to install GitHub Copilot CLI during build
- Add CLI patching step in Docker build process
- Ensure CLI is available in runtime image
- May need to install additional dependencies (git, gh CLI if needed for Copilot)

### 6. Configuration Updates

- Create or update `.copilot/config.json` with `gpt-4.1` model configuration
- Update environment variable handling for GITHUB_TOKEN (still needed for Copilot auth)
- Remove MCP-specific configuration

## Implementation Notes

**Copilot CLI Execution Pattern:**

```typescript
// Example of how CLI will be called
const result = await execCopilotCli({
  prompt: 'Your prompt here',
  model: 'gpt-4.1',
  allowAllTools: true,
  cwd: process.cwd(),
});
```

**JSON Response Handling:**

CLI may wrap JSON in markdown code blocks or add explanatory text. Service must extract JSON using regex/parsing.

**Authentication:**

Copilot CLI uses GITHUB_TOKEN for authentication, same as current MCP setup.

### To-dos

- [x] Install @github/copilot locally and create patch script
- [x] Create src/services/copilot/cli.ts with programmatic execution
- [x] Replace MCP and AI SDK in src/interactions/slashCommands/new.ts
- [x] Replace AI SDK in src/services/context/analyzer.ts
- [x] Replace AI SDK in src/services/prompt/builder.ts
- [x] Delete or repurpose src/utils/githubMcpTest.ts
- [x] Remove old AI dependencies from package.json
- [x] Update Dockerfile to support Copilot CLI in production
- [x] Create .copilot/config.json with gpt-4.1 model
- [x] Add startup verification for Copilot CLI patching
