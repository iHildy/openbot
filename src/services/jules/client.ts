import axios, { AxiosInstance, AxiosResponse } from 'axios';
import CircuitBreaker from 'opossum';
import { v4 as uuidv4 } from 'uuid';
import { botConfig } from '../../config/bot.config.js';
import { logError } from '../../utils/errorHandler.js';
import { logger } from '../../utils/logger.js';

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
  public response?: { status?: number };

  constructor(
    public status: number,
    message: string,
    response?: { status?: number }
  ) {
    super(message);
    this.name = 'JulesApiError';
    this.response = response;
  }
}

export class JulesClient {
  private axios: AxiosInstance;
  private circuitBreaker: CircuitBreaker;

  constructor() {
    logger.info(
      {
        hasApiKey: !!botConfig.jules.apiKey,
        apiKeyLength: botConfig.jules.apiKey.length,
        baseUrl: botConfig.jules.baseUrl,
      },
      'Initializing JulesClient'
    );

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
        throw new JulesApiError(
          error.response?.status || 500,
          error.message,
          error.response
        );
      }
    );

    const circuitOptions = {
      timeout: botConfig.jules.timeout,
      errorThresholdPercentage: 100,
      volumeThreshold: 5,
      rollingCountTimeout: 10 * 60 * 1000,
      resetTimeout: 5 * 60 * 1000,
    };
    this.circuitBreaker = new CircuitBreaker(
      async (fn: () => Promise<unknown>) => await fn(),
      circuitOptions
    );
    this.circuitBreaker.on('open', () =>
      logger.info('Jules API circuit breaker opened')
    );
    this.circuitBreaker.on('close', () =>
      logger.info('Jules API circuit breaker closed')
    );
    this.circuitBreaker.on('halfOpen', () =>
      logger.info('Jules API circuit breaker half-open')
    );
  }

  private async delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private isRetryableError(error: unknown): boolean {
    if (!error || typeof error !== 'object') return false;
    const err = error as { response?: { status?: number } };
    // Network errors (no response)
    if (!err.response) return true;
    // 5xx server errors
    if (err.response.status && err.response.status >= 500) return true;
    return false;
  }

  private async retryRequest<T>(
    request: () => Promise<AxiosResponse<T>>,
    correlationId: string,
    method: string,
    url: string,
    params?: Record<string, unknown>
  ): Promise<T> {
    const startTime = Date.now();
    logger.info({ correlationId, method, url, params }, 'API call started');
    const maxRetries = 3;
    const baseDelay = botConfig.jules.retryDelay;
    let lastError: Error;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const response = await request();
        const duration = Date.now() - startTime;
        logger.info(
          { correlationId, method, url, status: response.status, duration },
          'API call succeeded'
        );
        return response.data;
      } catch (error) {
        lastError = error as Error;

        if (!this.isRetryableError(error)) {
          await logError(lastError, correlationId);
          throw lastError;
        }
        if (attempt < maxRetries) {
          const delayMs = baseDelay * Math.pow(2, attempt);
          logger.info(
            { correlationId, attempt: attempt + 1, error: lastError.message },
            'Retrying API call'
          );
          await this.delay(delayMs);
        }
      }
    }
    await logError(lastError!, correlationId);
    throw lastError!;
  }

  async listSources(): Promise<Source[]> {
    const correlationId = uuidv4();
    const allSources: Source[] = [];
    let pageToken: string | undefined;

    do {
      const params: Record<string, string | number> = { pageSize: 100 };
      if (pageToken) {
        params.pageToken = pageToken;
      }

      const data = await this.circuitBreaker.fire(() =>
        this.retryRequest(
          () => this.axios.get('/sources', { params }),
          correlationId,
          'GET',
          '/sources',
          params
        )
      );

      const response = data as { sources: Source[]; nextPageToken?: string };
      allSources.push(...response.sources);
      pageToken = response.nextPageToken;

      logger.debug(
        {
          correlationId,
          sourcesCount: response.sources.length,
          totalSourcesSoFar: allSources.length,
          hasNextPage: !!pageToken,
        },
        'Fetched sources page'
      );
    } while (pageToken);

    logger.info(
      { correlationId, totalSources: allSources.length },
      'Completed fetching all sources'
    );

    return allSources;
  }

  async createSession(
    prompt: string,
    source: string,
    branch: string,
    options: CreateSessionOptions = {}
  ): Promise<Session> {
    const correlationId = uuidv4();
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
    const session = await this.circuitBreaker.fire(() =>
      this.retryRequest(
        () => this.axios.post('/sessions', body),
        correlationId,
        'POST',
        '/sessions',
        body
      )
    );
    return session as Session;
  }

  async getSession(sessionId: string): Promise<Session> {
    const correlationId = uuidv4();
    const session = await this.circuitBreaker.fire(() =>
      this.retryRequest(
        () => this.axios.get(`/sessions/${sessionId}`),
        correlationId,
        'GET',
        `/sessions/${sessionId}`
      )
    );
    return session as Session;
  }

  async listActivities(sessionId: string): Promise<Activity[]> {
    const correlationId = uuidv4();
    const data = await this.circuitBreaker.fire(() =>
      this.retryRequest(
        () => this.axios.get(`/sessions/${sessionId}/activities`),
        correlationId,
        'GET',
        `/sessions/${sessionId}/activities`
      )
    );

    // Validate response structure
    if (!data || typeof data !== 'object' || data === null) {
      logger.error(
        { correlationId, sessionId, data, dataType: typeof data },
        'Invalid API response: not a valid object'
      );
      throw new Error('Invalid API response format');
    }

    const response = data as { activities?: unknown; nextPageToken?: string };

    if (!response.activities) {
      logger.warn(
        { correlationId, sessionId },
        'API response missing activities field'
      );
      return [];
    }

    if (!Array.isArray(response.activities)) {
      logger.error(
        {
          correlationId,
          sessionId,
          activitiesType: typeof response.activities,
        },
        'API response activities field is not an array'
      );
      throw new Error('API response activities field is not an array');
    }

    logger.debug(
      {
        correlationId,
        sessionId,
        activitiesCount: response.activities.length,
        activitiesType: typeof response.activities,
        firstActivity:
          response.activities.length > 0
            ? {
                id: response.activities[0].id,
                originator: response.activities[0].originator,
              }
            : null,
      },
      'Successfully retrieved activities'
    );
    return response.activities as Activity[];
  }

  async sendMessage(sessionId: string, message: string): Promise<void> {
    const correlationId = uuidv4();
    await this.circuitBreaker.fire(() =>
      this.retryRequest(
        () =>
          this.axios.post(`/sessions/${sessionId}:sendMessage`, {
            prompt: message,
          }),
        correlationId,
        'POST',
        `/sessions/${sessionId}:sendMessage`,
        { prompt: message }
      )
    );
  }

  async approvePlan(sessionId: string): Promise<void> {
    const correlationId = uuidv4();
    await this.circuitBreaker.fire(() =>
      this.retryRequest(
        () => this.axios.post(`/sessions/${sessionId}:approvePlan`, {}),
        correlationId,
        'POST',
        `/sessions/${sessionId}:approvePlan`
      )
    );
  }
}
