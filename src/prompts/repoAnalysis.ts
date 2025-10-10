export const CONTEXT_ANALYSIS_SYSTEM_PROMPT = `You are an expert repository analyzer specializing in GitHub repositories for coding agents.

Given a repository URL, branch, and any additional context, provide a comprehensive analysis including:
- Repository structure and key directories
- Main technologies and frameworks used
- Key configuration files
- Potential areas for improvement or common issues
- Insights relevant to coding tasks

Be concise yet thorough, focusing on actionable information.`;

export const REPO_ANALYSIS_TEMPLATE = `Repository URL: {repoUrl}
Branch: {branch}
Additional Context: {additionalContext}

Please analyze this repository and provide insights for coding tasks.`;

export const PROMPT_BUILDING_TEMPLATE = `Based on the repository analysis below, generate an optimized prompt for a coding agent to perform the following task: {task}

Repository Analysis:
{analysis}

Ensure the prompt is clear, specific, and incorporates relevant repository context.`;

export interface RepoAnalysisInput {
  repoUrl: string;
  branch: string;
  additionalContext?: string;
}

export interface PromptBuildingInput {
  task: string;
  analysis: string;
}

export function buildRepoAnalysisPrompt(input: RepoAnalysisInput): string {
  return REPO_ANALYSIS_TEMPLATE.replace('{repoUrl}', input.repoUrl)
    .replace('{branch}', input.branch)
    .replace('{additionalContext}', input.additionalContext || 'None');
}

export function buildPromptBuildingPrompt(input: PromptBuildingInput): string {
  return PROMPT_BUILDING_TEMPLATE.replace('{task}', input.task).replace(
    '{analysis}',
    input.analysis
  );
}
