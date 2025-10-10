import axios, { AxiosInstance, AxiosResponse } from 'axios';
import { botConfig } from '../../config/bot.config.js';

interface Source {
  name: string;
  id: string;
  githubRepo: {
    owner: string;
    repo: string;
    isPrivate: boolean;
    defaultBranch: {
      displayName: string;
    };
    branches: Array<{
      displayName: string;
    }>;
  };
}

interface Session {
  name: string;
  id: string;
  prompt: string;
  sourceContext: {
    source: string;
    githubRepoContext: {
      startingBranch: string;
    };
  };
  title?: string;
  requirePlanApproval?: boolean;
  automationMode?: string;
  createTime: string;
  updateTime: string;
  state: string;
  url: string;
  outputs?: Array<{
    pullRequest?: {
      url: string;
      title: string;
      description: string;
    };
  }>;
}

export interface Activity {
  name: string;
  id: string;
  description: string;
  createTime: string;
  originator: string;
  artifacts?: Array<{
    changeSet?: {
      source: string;
      gitPatch?: {
        unidiffPatch: string;
        baseCommitId: string;
        suggestedCommitMessage: string;
      };
    };
    media?: {
      data: string;
      mimeType: string;
    };
    bashOutput?: {
      command: string;
      output: string;
      exitCode: number;
    };
  }>;
  agentMessaged?: {
    agentMessage: string;
  };
  userMessaged?: {
    userMessage: string;
  };
  planGenerated?: {
    plan: {
      id: string;
      steps: Array<{
        id: string;
        title: string;
        description: string;
        index: number;
      }>;
      createTime: string;
    };
  };
  planApproved?: {
    planId: string;
  };
  progressUpdated?: {
    title: string;
    description: string;
  };
  sessionCompleted?: Record<string, never>;
  sessionFailed?: {
    reason: string;
  };
}

interface CreateSessionOptions {
  title?: string;
  requirePlanApproval?: boolean;
  automationMode?: string;
}

class JulesApiError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
    this.name = 'JulesApiError';
  }
}

export class JulesClient {
  private axios: AxiosInstance;

  constructor() {
    this.axios = axios.create({
      baseURL: botConfig.jules.baseUrl,
      timeout: botConfig.jules.timeout,
      headers: {
        'X-Goog-Api-Key': botConfig.jules.apiKey,
        'Content-Type': 'application/json',
      },
    });

    this.axios.interceptors.response.use(
      (response) => response,
      async (error) => {
        if (error.response?.status === 429) {
          await this.delay(1000);
          return this.axios.request(error.config);
        }
        throw new JulesApiError(error.response?.status || 500, error.message);
      }
    );
  }

  private async delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private async retryRequest<T>(
    request: () => Promise<AxiosResponse<T>>
  ): Promise<T> {
    let lastError: Error;
    for (let i = 0; i <= botConfig.jules.retries; i++) {
      try {
        const response = await request();
        return response.data;
      } catch (error) {
        lastError = error as Error;
        if (i < botConfig.jules.retries) {
          await this.delay(botConfig.jules.retryDelay * (i + 1));
        }
      }
    }
    throw lastError!;
  }

  async listSources(): Promise<Source[]> {
    return this.retryRequest(() => this.axios.get('/sources')).then(
      (data: { sources: Source[] }) => data.sources
    );
  }

  async createSession(
    prompt: string,
    source: string,
    branch: string,
    options: CreateSessionOptions = {}
  ): Promise<Session> {
    const body = {
      prompt,
      sourceContext: {
        source: `sources/${source}`,
        githubRepoContext: {
          startingBranch: branch,
        },
      },
      ...options,
    };
    return this.retryRequest(() => this.axios.post('/sessions', body));
  }

  async getSession(sessionId: string): Promise<Session> {
    return this.retryRequest(() => this.axios.get(`/sessions/${sessionId}`));
  }

  async listActivities(sessionId: string): Promise<Activity[]> {
    return this.retryRequest(() =>
      this.axios.get(`/sessions/${sessionId}/activities`)
    ).then((data: { activities: Activity[] }) => data.activities);
  }

  async sendMessage(sessionId: string, message: string): Promise<void> {
    await this.retryRequest(() =>
      this.axios.post(`/sessions/${sessionId}:sendMessage`, {
        prompt: message,
      })
    );
  }

  async approvePlan(sessionId: string): Promise<void> {
    await this.retryRequest(() =>
      this.axios.post(`/sessions/${sessionId}:approvePlan`)
    );
  }
}
