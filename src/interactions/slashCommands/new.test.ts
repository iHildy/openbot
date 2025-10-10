import { executeCopilotCliWithJson } from '../../services/copilot/cli.js';
import { buildRepoSuggestionPrompt } from '../../utils/promptBuilder.js';

interface Suggestion {
  repo: string;
  branch: string;
  reasoning: string;
  confidence: number;
  alternatives: Array<{ repo: string; branch: string; reasoning: string }>;
}

// Test data from actual usage
const TASK = 'bug on payment schedules/[id] page';
const GUILD_NAME = 'Just Me';
const CHANNEL_NAME = 'phi-delt-monorepo';
const CHANNEL_DESCRIPTION = 'No description';
const DISCORD_MESSAGES = [
  'ihildy: It seems theres a bug on the /admin/treasuruer/payment-schedules/[id]/page where no matter what the status of the payment schedule is it always shows the alert that something went wrong. Not all of the cards ont he payment-schedules/page have the error so there must be a discrepency',
];

// Optional expected values for validation
const EXPECTED_REPO_PATTERN = /^[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+$/;
const EXPECTED_BRANCH_PATTERN = /^[a-zA-Z0-9_/-]+$/;
const MIN_CONFIDENCE = 0.0;
const MAX_CONFIDENCE = 1.0;

// Optional specific expected values (can be adjusted based on actual results)
// Uncomment these when you want to validate against specific expected values
const EXPECTED_REPO = 'ihildy/phi-delt-monorepo';
// const EXPECTED_BRANCH = 'main';

describe('new.ts - Repo Suggestion', () => {
  describe('buildRepoSuggestionPrompt', () => {
    it('should build a valid prompt with test data', () => {
      const prompt = buildRepoSuggestionPrompt({
        task: TASK,
        guildName: GUILD_NAME,
        channelName: CHANNEL_NAME,
        channelDescription: CHANNEL_DESCRIPTION,
        messages: DISCORD_MESSAGES,
      });

      expect(prompt).toContain(TASK);
      expect(prompt).toContain(GUILD_NAME);
      expect(prompt).toContain(CHANNEL_NAME);
      expect(prompt).toContain(CHANNEL_DESCRIPTION);
      expect(prompt).toContain(DISCORD_MESSAGES[0]);
      expect(prompt).toContain('Return JSON in this exact format');
    });

    it('should include all context fields in the prompt', () => {
      const prompt = buildRepoSuggestionPrompt({
        task: TASK,
        guildName: GUILD_NAME,
        channelName: CHANNEL_NAME,
        channelDescription: CHANNEL_DESCRIPTION,
        messages: DISCORD_MESSAGES,
      });

      expect(prompt).toContain('User task:');
      expect(prompt).toContain('Discord Context:');
      expect(prompt).toContain('Guild:');
      expect(prompt).toContain('Channel:');
      expect(prompt).toContain('Channel Description:');
      expect(prompt).toContain('Recent Discord Messages:');
    });

    it('should include task matching priorities', () => {
      const prompt = buildRepoSuggestionPrompt({
        task: TASK,
        guildName: GUILD_NAME,
        channelName: CHANNEL_NAME,
        channelDescription: CHANNEL_DESCRIPTION,
        messages: DISCORD_MESSAGES,
      });

      expect(prompt).toContain('Task Content Matching (High Priority)');
      expect(prompt).toContain('Contextual Relevance (Medium Priority)');
      expect(prompt).toContain('Recency (Lower Priority)');
    });
  });

  describe('executeCopilotCliWithJson', () => {
    it('should successfully analyze repo suggestion from test data', async () => {
      const prompt = buildRepoSuggestionPrompt({
        task: TASK,
        guildName: GUILD_NAME,
        channelName: CHANNEL_NAME,
        channelDescription: CHANNEL_DESCRIPTION,
        messages: DISCORD_MESSAGES,
      });

      const result = await executeCopilotCliWithJson<Suggestion>({
        prompt,
        model: 'gpt-4.1',
        allowAllTools: true,
        cwd: process.cwd(),
        maxRetries: 2,
      });

      // Verify the result structure
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.error).toBeUndefined();

      if (result.data) {
        // Verify suggestion structure
        expect(result.data).toHaveProperty('repo');
        expect(result.data).toHaveProperty('branch');
        expect(result.data).toHaveProperty('reasoning');
        expect(result.data).toHaveProperty('confidence');
        expect(result.data).toHaveProperty('alternatives');

        // Verify data types
        expect(typeof result.data.repo).toBe('string');
        expect(typeof result.data.branch).toBe('string');
        expect(typeof result.data.reasoning).toBe('string');
        expect(typeof result.data.confidence).toBe('number');
        expect(Array.isArray(result.data.alternatives)).toBe(true);

        // Verify format patterns
        expect(result.data.repo).toMatch(EXPECTED_REPO_PATTERN);
        expect(result.data.branch).toMatch(EXPECTED_BRANCH_PATTERN);

        // Verify confidence range
        expect(result.data.confidence).toBeGreaterThanOrEqual(MIN_CONFIDENCE);
        expect(result.data.confidence).toBeLessThanOrEqual(MAX_CONFIDENCE);

        // Verify reasoning is not empty
        expect(result.data.reasoning.length).toBeGreaterThan(0);

        // Verify alternatives structure
        result.data.alternatives.forEach((alt) => {
          expect(alt).toHaveProperty('repo');
          expect(alt).toHaveProperty('branch');
          expect(alt).toHaveProperty('reasoning');
          expect(typeof alt.repo).toBe('string');
          expect(typeof alt.branch).toBe('string');
          expect(typeof alt.reasoning).toBe('string');
          expect(alt.repo).toMatch(EXPECTED_REPO_PATTERN);
          expect(alt.branch).toMatch(EXPECTED_BRANCH_PATTERN);
        });
      }
    }, 60000); // 60 second timeout for API call

    it('should match expected repo and branch (if configured)', async () => {
      const prompt = buildRepoSuggestionPrompt({
        task: TASK,
        guildName: GUILD_NAME,
        channelName: CHANNEL_NAME,
        channelDescription: CHANNEL_DESCRIPTION,
        messages: DISCORD_MESSAGES,
      });

      const result = await executeCopilotCliWithJson<Suggestion>({
        prompt,
        model: 'gpt-4.1',
        allowAllTools: true,
        cwd: process.cwd(),
        maxRetries: 2,
      });

      if (result.success && result.data) {
        // Log the actual result for manual verification
        console.log('Suggested repo:', result.data.repo);
        console.log('Suggested branch:', result.data.branch);
        console.log('Reasoning:', result.data.reasoning);
        console.log('Confidence:', result.data.confidence);

        // Uncomment these assertions once you know the expected values
        expect(result.data.repo).toBe(EXPECTED_REPO);
        // expect(result.data.branch).toBe(EXPECTED_BRANCH);
      }
    }, 60000); // 60 second timeout for API call

    it('should execute Copilot CLI with test data', async () => {
      const prompt = buildRepoSuggestionPrompt({
        task: TASK,
        guildName: GUILD_NAME,
        channelName: CHANNEL_NAME,
        channelDescription: CHANNEL_DESCRIPTION,
        messages: DISCORD_MESSAGES,
      });

      const result = await executeCopilotCliWithJson<Suggestion>({
        prompt,
        model: 'gpt-4.1',
        allowAllTools: true,
        cwd: process.cwd(),
        maxRetries: 0,
      });

      // Verify the result structure matches our expectations
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.error).toBeUndefined();

      if (result.data) {
        // Verify suggestion structure
        expect(result.data).toHaveProperty('repo');
        expect(result.data).toHaveProperty('branch');
        expect(result.data).toHaveProperty('reasoning');
        expect(result.data).toHaveProperty('confidence');
        expect(result.data).toHaveProperty('alternatives');

        // Verify data types
        expect(typeof result.data.repo).toBe('string');
        expect(typeof result.data.branch).toBe('string');
        expect(typeof result.data.reasoning).toBe('string');
        expect(typeof result.data.confidence).toBe('number');
        expect(Array.isArray(result.data.alternatives)).toBe(true);

        // Verify format patterns
        expect(result.data.repo).toMatch(EXPECTED_REPO_PATTERN);
        expect(result.data.branch).toMatch(EXPECTED_BRANCH_PATTERN);

        // Verify confidence range
        expect(result.data.confidence).toBeGreaterThanOrEqual(MIN_CONFIDENCE);
        expect(result.data.confidence).toBeLessThanOrEqual(MAX_CONFIDENCE);

        // Verify reasoning is not empty
        expect(result.data.reasoning.length).toBeGreaterThan(0);

        // Verify alternatives structure
        result.data.alternatives.forEach((alt) => {
          expect(alt).toHaveProperty('repo');
          expect(alt).toHaveProperty('branch');
          expect(alt).toHaveProperty('reasoning');
          expect(typeof alt.repo).toBe('string');
          expect(typeof alt.branch).toBe('string');
          expect(typeof alt.reasoning).toBe('string');
          expect(alt.repo).toMatch(EXPECTED_REPO_PATTERN);
          expect(alt.branch).toMatch(EXPECTED_BRANCH_PATTERN);
        });
      }
    }, 30000); // 30 second timeout for CLI execution
  });

  describe('Suggestion Type Validation', () => {
    it('should validate Suggestion interface structure', () => {
      const validSuggestion: Suggestion = {
        repo: 'owner/repo',
        branch: 'main',
        reasoning: 'This matches the task',
        confidence: 0.85,
        alternatives: [
          {
            repo: 'owner/other-repo',
            branch: 'develop',
            reasoning: 'Alternative option',
          },
        ],
      };

      expect(validSuggestion).toHaveProperty('repo');
      expect(validSuggestion).toHaveProperty('branch');
      expect(validSuggestion).toHaveProperty('reasoning');
      expect(validSuggestion).toHaveProperty('confidence');
      expect(validSuggestion).toHaveProperty('alternatives');
      expect(Array.isArray(validSuggestion.alternatives)).toBe(true);
    });
  });
});
