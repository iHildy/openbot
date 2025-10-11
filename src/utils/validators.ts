import fs from 'fs';
import path from 'path';
import { botConfig } from '../config/bot.config.js';
import { executeCopilotCli } from '../services/copilot/cli.js';
import { Activity } from '../services/jules/client.js';

export function validateRepoFormat(repo: string): boolean {
  return /^[\w.-]+\/[\w.-]+$/.test(repo);
}

export function validateSessionIDs(ids: string | string[]): boolean {
  const idArray = Array.isArray(ids) ? ids : [ids];
  return idArray.every((id) =>
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      id
    )
  );
}

export function validateMessageCounts(count: number): boolean {
  return Number.isInteger(count) && count >= 0;
}

/**
 * Determines the activity type based on which optional field is present
 */
function getActivityType(activity: Activity): string | null {
  if (activity.sessionCompleted) return 'sessionCompleted';
  if (activity.sessionFailed) return 'sessionFailed';
  if (activity.planGenerated) return 'planGenerated';
  if (activity.planApproved) return 'planApproved';
  if (activity.progressUpdated) return 'progressUpdated';
  if (activity.agentMessaged) return 'agentMessaged';
  if (activity.userMessaged) return 'userMessaged';
  if (activity.artifacts?.some((a) => a.changeSet)) return 'changeSet';
  if (activity.artifacts?.some((a) => a.media)) return 'media';
  if (activity.artifacts?.some((a) => a.bashOutput)) return 'bashOutput';
  return null;
}

/**
 * Checks if an activity should be sent to Discord based on the configured activity filter
 */
export function shouldSendActivity(activity: Activity): boolean {
  const activityType = getActivityType(activity);
  return activityType ? botConfig.activityFilter.includes(activityType) : false;
}

/**
 * Verify that GitHub Copilot CLI is properly installed and patched
 */
export async function verifyCopilotCliSetup(): Promise<{
  success: boolean;
  error?: string;
}> {
  try {
    // Find the Copilot CLI index.js file
    const copilotIndexPath = path.join(
      process.cwd(),
      'node_modules',
      '@github',
      'copilot',
      'index.js'
    );

    // Check if CLI is installed
    if (!fs.existsSync(copilotIndexPath)) {
      return {
        success: false,
        error:
          'GitHub Copilot CLI not found. Make sure @github/copilot is installed as a dependency.',
      };
    }

    // Check if CLI is patched (contains gpt-4.1 model in the specific model array line)
    const content = fs.readFileSync(copilotIndexPath, 'utf8');
    const modelArrayLine = content.match(/var Nk=\[.*?\];/)?.[0];
    if (!modelArrayLine || !modelArrayLine.includes('gpt-4.1')) {
      return {
        success: false,
        error:
          'GitHub Copilot CLI is not patched. Run "node scripts/patch-copilot-cli.js" to patch it.',
      };
    }

    console.log('✅ Copilot CLI patch verified');

    // Test CLI functionality with a simple command (only if enabled in config)
    if (botConfig.copilotCli.enableFullCliTest) {
      console.log('🔍 Testing Copilot CLI functionality...');
      const testResult = await executeCopilotCli({
        prompt: 'Hello, just testing if you work.',
        model: 'gpt-4.1',
        timeout: 10000, // 10 second timeout for test
        cwd: process.cwd(),
      });

      if (!testResult.success) {
        return {
          success: false,
          error: `Copilot CLI test failed: ${testResult.error}`,
        };
      }

      console.log(
        '✅ Copilot CLI full verification with API request successful'
      );
    } else {
      console.log(
        '⏭️  Skipping Copilot CLI full verification with API request (disabled in config)'
      );
    }
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: `Error verifying Copilot CLI: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}
