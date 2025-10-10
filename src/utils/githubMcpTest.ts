import { openai } from '@ai-sdk/openai';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { experimental_createMCPClient, generateText } from 'ai';
import chalk from 'chalk';

/**
 * Tests GitHub MCP connection by initializing client and verifying tools access
 * @returns Promise<boolean> - true if connection successful, false otherwise
 */
export async function testGitHubMcpConnection(): Promise<boolean> {
  // Check if GitHub token is available
  if (!process.env.GITHUB_TOKEN) {
    console.log(
      chalk.red('[MCP TEST] GitHub token not found in environment variables')
    );
    return false;
  }

  let mcpClient;
  try {
    console.log(chalk.blue('[MCP TEST] Testing GitHub MCP connection...'));

    // Initialize GitHub MCP client using same configuration as new.ts command
    const githubMcpUrl = new URL('https://api.githubcopilot.com/mcp/');
    mcpClient = await experimental_createMCPClient({
      transport: new StreamableHTTPClientTransport(githubMcpUrl, {
        requestInit: {
          headers: {
            Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
          },
        },
      }),
    });

    // Verify connection by attempting to get tools
    const tools = await mcpClient.tools();
    console.log(
      chalk.green(
        `[MCP TEST] Retrieved ${Object.keys(tools).length} MCP tools:`
      )
    );
    Object.keys(tools).forEach((toolName) => {
      console.log(chalk.gray(`  - ${toolName}`));
    });

    // Test calling a tool directly to see if it works
    console.log(chalk.blue('[MCP TEST] Testing tool execution...'));
    const testPrompt =
      'Search for repositories with "discord" in the name and return the results as JSON.';

    console.log(chalk.gray(`[MCP TEST] Test prompt: ${testPrompt}`));

    const testResult = await generateText({
      model: openai('gpt-4o-mini'), // Use a cheaper model for testing
      tools: tools,
      prompt: testPrompt,
    });

    console.log(chalk.green(`[MCP TEST] Tool execution completed`));
    console.log(
      chalk.gray(
        `[MCP TEST] Tool calls made: ${testResult.toolCalls?.length || 0}`
      )
    );
    console.log(
      chalk.gray(
        `[MCP TEST] Response length: ${testResult.text?.length || 0} characters`
      )
    );

    if (testResult.text) {
      console.log(
        chalk.gray(
          `[MCP TEST] Response preview: ${testResult.text.substring(0, 200)}...`
        )
      );
    } else {
      console.log(chalk.red('[MCP TEST] No text response from AI'));
    }

    if (testResult.toolCalls && testResult.toolCalls.length > 0) {
      console.log(chalk.gray('[MCP TEST] Tool call details:'));
      testResult.toolCalls.forEach((call, index) => {
        console.log(chalk.gray(`  ${index + 1}. ${call.toolName}`));
      });
    }

    console.log(chalk.green('[MCP TEST] GitHub MCP connection successful'));
    return true;
  } catch (error) {
    console.log(chalk.red(`[MCP TEST] GitHub MCP connection failed: ${error}`));
    console.log(chalk.red(`[MCP TEST] Error details:`, error));
    return false;
  } finally {
    // Clean up client
    if (mcpClient) {
      try {
        await mcpClient.close();
      } catch (error) {
        console.warn(
          chalk.yellow(`[MCP TEST] Failed to close MCP client: ${error}`)
        );
      }
    }
  }
}
