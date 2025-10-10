#!/usr/bin/env node

/**
 * Patch script for GitHub Copilot CLI to add gpt-4.1 model support
 * Based on community workaround: https://github.com/github/copilot-cli/issues/1
 */

import fs from 'fs';
import path from 'path';

// Find the Copilot CLI index.js file
const copilotIndexPath = path.join(
  process.cwd(),
  'node_modules',
  '@github',
  'copilot',
  'index.js'
);

// Original model array (as of v0.0.338)
const originalModels = '["claude-sonnet-4.5","claude-sonnet-4","gpt-5"]';

// Extended model array with current GA and public preview models
const extendedModels =
  '["gpt-4.1","gpt-5-mini","gpt-5","claude-sonnet-4.5","claude-opus-4.1","claude-sonnet-4","gemini-2.5-pro","grok-code-fast-1"]';

try {
  console.log('🔧 Patching GitHub Copilot CLI to add gpt-4.1 model support...');

  if (!fs.existsSync(copilotIndexPath)) {
    console.error('❌ Copilot CLI index.js not found at:', copilotIndexPath);
    console.error('Make sure @github/copilot is installed as a dependency');
    process.exit(1);
  }

  let content = fs.readFileSync(copilotIndexPath, 'utf8');

  // Check if already patched by looking at the specific model array line
  const modelArrayLine = content.match(/var Nk=\[.*?\];/)?.[0];
  if (modelArrayLine && modelArrayLine.includes('gpt-4.1')) {
    console.log('✅ Copilot CLI already patched');
    process.exit(0);
  }

  // Replace the model array
  const patchedContent = content.replace(originalModels, extendedModels);

  if (patchedContent === content) {
    console.error('❌ Failed to find model array in Copilot CLI index.js');
    console.error('This patch may need updating for the current CLI version');
    process.exit(1);
  }

  fs.writeFileSync(copilotIndexPath, patchedContent, 'utf8');
  console.log(
    '✅ Successfully patched Copilot CLI to support gpt-4.1 and other models'
  );
} catch (error) {
  console.error('❌ Error patching Copilot CLI:', error.message);
  process.exit(1);
}
