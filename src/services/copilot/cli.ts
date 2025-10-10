import { execFile } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import { promisify } from 'util';
import { logger } from '../../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const execFileAsync = promisify(execFile);

export interface CopilotCliOptions {
  prompt: string;
  model?: string;
  allowAllTools?: boolean;
  cwd?: string;
  timeout?: number;
  maxRetries?: number;
}

export interface CopilotCliResult {
  success: boolean;
  output: string;
  error?: string;
  exitCode?: number;
}

/**
 * Execute GitHub Copilot CLI in programmatic mode
 */
export async function executeCopilotCli(
  options: CopilotCliOptions
): Promise<CopilotCliResult> {
  const {
    prompt,
    model = 'gpt-4.1',
    allowAllTools = true,
    cwd = process.cwd(),
    timeout = 30000, // 30 seconds
  } = options;

  // Build command arguments
  const args: string[] = ['-p', prompt];

  if (allowAllTools) {
    args.push('--allow-all-tools');
  }

  // Find the Copilot CLI executable
  const copilotBinPath = path.join(
    __dirname,
    '..',
    '..',
    '..',
    'node_modules',
    '.bin',
    'copilot'
  );

  logger.info(
    {
      copilotCli: {
        prompt,
        model,
        allowAllTools,
        cwd,
        timeout,
        args,
        executable: copilotBinPath,
      },
    },
    'Executing GitHub Copilot CLI'
  );

  try {
    // Set environment variables for Copilot CLI
    const env = {
      ...process.env,
      COPILOT_MODEL: model,
    };

    const result = await execFileAsync(copilotBinPath, args, {
      cwd,
      env,
      timeout,
      maxBuffer: 1024 * 1024, // 1MB buffer
    });

    logger.info(
      {
        copilotCli: {
          success: true,
          outputLength: result.stdout.length,
          errorLength: result.stderr?.length || 0,
          exitCode: 0,
          output: result.stdout,
          error: result.stderr || undefined,
        },
      },
      'GitHub Copilot CLI execution successful'
    );

    return {
      success: true,
      output: result.stdout,
      error: result.stderr || undefined,
      exitCode: 0,
    };
  } catch (error: unknown) {
    const err = error as {
      stdout?: string;
      stderr?: string;
      message?: string;
      code?: number;
    };

    logger.error(
      {
        copilotCli: {
          success: false,
          output: err.stdout || '',
          error: err.stderr || err.message || 'Unknown error',
          exitCode: err.code || 1,
        },
        error: err.message || 'Unknown error',
      },
      'GitHub Copilot CLI execution failed'
    );

    return {
      success: false,
      output: err.stdout || '',
      error: err.stderr || err.message || 'Unknown error',
      exitCode: err.code || 1,
    };
  }
}

/**
 * Find JSON objects in text using balanced brace matching
 * This properly handles multiline JSON with newlines in string values
 */
function findBalancedJsonObjects(text: string): string[] {
  const objects: string[] = [];
  let braceCount = 0;
  let startIndex = -1;
  let inString = false;
  let escapeNext = false;

  logger.debug(
    {
      balancedBrace: {
        textLength: text.length,
        textPreview: text.substring(0, 100),
      },
    },
    'Starting balanced brace matching'
  );

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    if (escapeNext) {
      escapeNext = false;
      continue;
    }

    if (char === '\\') {
      escapeNext = true;
      continue;
    }

    if (char === '"' && !escapeNext) {
      inString = !inString;
      continue;
    }

    if (inString) {
      continue;
    }

    if (char === '{') {
      if (braceCount === 0) {
        startIndex = i;
        logger.debug(
          { balancedBrace: { startIndex: i, char: char } },
          'Found opening brace'
        );
      }
      braceCount++;
    } else if (char === '}') {
      braceCount--;
      logger.debug(
        { balancedBrace: { braceCount, startIndex, char: char, position: i } },
        'Found closing brace'
      );
      if (braceCount === 0 && startIndex !== -1) {
        const jsonObject = text.substring(startIndex, i + 1);
        logger.debug(
          {
            balancedBrace: {
              foundObject: true,
              objectLength: jsonObject.length,
              objectPreview: jsonObject.substring(0, 50),
            },
          },
          'Found complete JSON object'
        );
        objects.push(jsonObject);
        startIndex = -1;
      }
    }
  }

  logger.debug(
    { balancedBrace: { foundObjectsCount: objects.length } },
    'Balanced brace matching completed'
  );

  return objects;
}

/**
 * Extract JSON from Copilot CLI output
 * CLI may wrap JSON in markdown code blocks, add explanatory text, or prefix with symbols
 */
export function extractJsonFromOutput(output: string): unknown | null {
  logger.debug(
    {
      jsonExtraction: {
        outputLength: output.length,
        output: output,
      },
    },
    'Starting JSON extraction from Copilot CLI output'
  );

  // Clean the output by removing common CLI artifacts
  const cleanedOutput = output
    .trim()
    .replace(/^[●•*]\s*/, '') // Remove bullet points/symbols at start
    .replace(/\n\s*$/, '') // Remove trailing newlines and whitespace
    .trim();

  logger.debug(
    {
      jsonExtraction: {
        cleanedOutputLength: cleanedOutput.length,
        cleanedOutput: cleanedOutput,
        first100: cleanedOutput.substring(0, 100),
        last100: cleanedOutput.substring(cleanedOutput.length - 100),
      },
    },
    'Cleaned output for JSON extraction'
  );

  // Copilot CLI wraps output for readability, breaking JSON across lines
  // Example: {"key":\n   "value"} needs to become {"key": "value"}
  const unwrappedOutput = cleanedOutput.replace(/\n\s+/g, ' ');

  logger.debug(
    {
      jsonExtraction: {
        unwrappedOutputLength: unwrappedOutput.length,
        first100: unwrappedOutput.substring(0, 100),
        last100: unwrappedOutput.substring(unwrappedOutput.length - 100),
      },
    },
    'Unwrapped output for JSON extraction'
  );

  try {
    // Try to parse the unwrapped output first (handles CLI text-wrapping)
    const result = JSON.parse(unwrappedOutput);
    logger.debug(
      { jsonExtraction: { method: 'unwrapped', success: true } },
      'JSON extracted from unwrapped output'
    );
    return result;
  } catch {
    // Try to parse the cleaned entire output as JSON (fallback for non-wrapped)
    try {
      const result = JSON.parse(cleanedOutput);
      logger.debug(
        { jsonExtraction: { method: 'direct', success: true } },
        'JSON extracted directly from cleaned output'
      );
      return result;
    } catch {}
    // Try again with trailing comma fixes
    try {
      const fixedCleanedOutput = cleanedOutput
        .replace(/,(\s*[}\]])/g, '$1') // Remove trailing commas before closing braces/brackets
        .replace(/,(\s*$)/gm, '$1'); // Remove trailing commas at end of lines

      logger.debug(
        {
          jsonExtraction: {
            method: 'direct_with_fixes',
            originalLength: cleanedOutput.length,
            fixedLength: fixedCleanedOutput.length,
          },
        },
        'Trying direct parse with trailing comma fixes'
      );

      const result = JSON.parse(fixedCleanedOutput);
      logger.debug(
        { jsonExtraction: { method: 'direct_with_fixes', success: true } },
        'JSON extracted directly from cleaned output with fixes'
      );
      return result;
    } catch {}

    // Look for JSON in code blocks
    const jsonBlockRegex = /```(?:json)?\n?([\s\S]*?)```/g;
    const matches = [...cleanedOutput.matchAll(jsonBlockRegex)];

    for (const [index, match] of matches.entries()) {
      try {
        const jsonStr = match[1].trim();
        const result = JSON.parse(jsonStr);
        logger.debug(
          {
            jsonExtraction: {
              method: 'codeblock',
              blockIndex: index,
              success: true,
              jsonLength: jsonStr.length,
            },
          },
          'JSON extracted from code block'
        );
        return result;
      } catch {
        continue;
      }
    }

    // Look for JSON objects using balanced brace matching for multiline support
    // This handles JSON objects that span multiple lines with newlines in strings
    const jsonObjects = findBalancedJsonObjects(cleanedOutput);

    logger.debug(
      {
        jsonExtraction: {
          method: 'balanced_braces',
          foundObjectsCount: jsonObjects.length,
          foundObjects: jsonObjects.map((obj) => ({
            length: obj.length,
            preview: obj.substring(0, 50) + (obj.length > 50 ? '...' : ''),
          })),
        },
      },
      'Balanced brace matching results'
    );

    for (const [index, jsonStr] of jsonObjects.entries()) {
      try {
        // Fix common JSON formatting issues
        const fixedJsonStr = jsonStr
          .replace(/,(\s*[}\]])/g, '$1') // Remove trailing commas before closing braces/brackets
          .replace(/,(\s*$)/gm, '$1'); // Remove trailing commas at end of lines

        logger.debug(
          {
            jsonExtraction: {
              method: 'balanced_braces',
              objectIndex: index,
              originalLength: jsonStr.length,
              fixedLength: fixedJsonStr.length,
              fixedJsonPreview: fixedJsonStr.substring(0, 100),
            },
          },
          'Attempting to parse fixed JSON'
        );

        const result = JSON.parse(fixedJsonStr);
        logger.debug(
          {
            jsonExtraction: {
              method: 'balanced_braces',
              objectIndex: index,
              success: true,
              jsonLength: fixedJsonStr.length,
            },
          },
          'JSON extracted using balanced brace matching'
        );
        return result;
      } catch (parseError) {
        logger.debug(
          {
            jsonExtraction: {
              method: 'balanced_braces',
              objectIndex: index,
              parseError:
                parseError instanceof Error
                  ? parseError.message
                  : 'Unknown error',
              jsonStr:
                jsonStr.substring(0, 200) + (jsonStr.length > 200 ? '...' : ''),
            },
          },
          'JSON parsing failed for extracted object'
        );
        continue;
      }
    }

    logger.warn(
      {
        jsonExtraction: {
          success: false,
          attemptedMethods: [
            'direct',
            'direct_with_fixes',
            'codeblock',
            'balanced_braces',
          ],
          outputLength: output.length,
          cleanedOutputLength: cleanedOutput.length,
          hasArtifacts: output !== cleanedOutput,
        },
      },
      'Failed to extract JSON from Copilot CLI output'
    );
    return null;
  }
}

/**
 * Execute Copilot CLI and parse JSON response with retry mechanism
 */
export async function executeCopilotCliWithJson<T = unknown>(
  options: CopilotCliOptions
): Promise<{
  success: boolean;
  data?: T;
  error?: string;
  rawOutput?: string;
  retries?: number;
}> {
  const maxRetries = options.maxRetries ?? 2; // Default to 2 retries
  let lastRawOutput = '';

  logger.info(
    {
      copilotCliJson: {
        prompt: options.prompt,
        model: options.model || 'gpt-4.1',
        allowAllTools: options.allowAllTools !== false,
        maxRetries,
      },
    },
    'Executing Copilot CLI with JSON parsing'
  );

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    logger.debug(
      { copilotCliJson: { attempt: attempt + 1, maxRetries: maxRetries + 1 } },
      `Copilot CLI JSON attempt ${attempt + 1}/${maxRetries + 1}`
    );

    const result = await executeCopilotCli({
      ...options,
      // Remove maxRetries from options passed to executeCopilotCli
      maxRetries: undefined,
    });

    if (!result.success) {
      if (attempt < maxRetries) {
        logger.warn(
          {
            copilotCliJson: {
              attempt: attempt + 1,
              maxRetries: maxRetries + 1,
              error: result.error,
              willRetry: true,
            },
          },
          'Copilot CLI execution failed, will retry'
        );
        continue;
      }

      logger.error(
        {
          copilotCliJson: {
            success: false,
            error: result.error,
            rawOutputLength: result.output.length,
            totalAttempts: attempt + 1,
          },
        },
        'Copilot CLI execution failed after all retries'
      );
      return {
        success: false,
        error: result.error,
        rawOutput: result.output,
        retries: attempt,
      };
    }

    lastRawOutput = result.output;
    const data = extractJsonFromOutput(result.output);

    if (data !== null) {
      logger.info(
        {
          copilotCliJson: {
            success: true,
            dataType: typeof data,
            dataKeys:
              data && typeof data === 'object'
                ? Object.keys(data as object)
                : undefined,
            rawOutputLength: result.output.length,
            attempts: attempt + 1,
          },
        },
        'Copilot CLI JSON execution successful'
      );

      return {
        success: true,
        data: data as T,
        rawOutput: result.output,
        retries: attempt,
      };
    }

    // JSON extraction failed, try again if we have retries left
    if (attempt < maxRetries) {
      logger.warn(
        {
          copilotCliJson: {
            attempt: attempt + 1,
            maxRetries: maxRetries + 1,
            jsonExtractionFailed: true,
            rawOutputLength: result.output.length,
            willRetry: true,
          },
        },
        'JSON extraction failed, will retry'
      );
      continue;
    }

    // All retries exhausted
    logger.error(
      {
        copilotCliJson: {
          success: false,
          error: 'Failed to extract JSON from CLI output after all retries',
          rawOutputLength: result.output.length,
          rawOutput: result.output,
          totalAttempts: attempt + 1,
        },
      },
      'JSON extraction failed after all retries'
    );
    return {
      success: false,
      error: 'Failed to extract JSON from CLI output',
      rawOutput: result.output,
      retries: attempt,
    };
  }

  // This should never be reached, but just in case
  return {
    success: false,
    error: 'Unexpected error in retry loop',
    rawOutput: lastRawOutput,
    retries: maxRetries,
  };
}
