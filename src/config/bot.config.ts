export interface JulesApiConfig {
  baseUrl: string;
  apiKey: string;
  timeout: number;
  retries: number;
  retryDelay: number;
}

export interface AiSdkConfig {
  model: string;
  temperature?: number;
  maxTokens?: number;
}

export interface MessageContextConfig {
  maxMessages: number;
  maxMessageLength: number;
}

export interface PollingConfig {
  sessionUpdateInterval: number;
  activityCheckInterval: number;
  maxConcurrentPolls: number;
}

export interface GitHubApiConfig {
  timeout: number;
  rateLimit: {
    maxRequests: number;
    windowMs: number;
  };
}

export interface LongPollingConfig {
  initialPollDelay: number;
  activePollDelay: number;
  moderatePollDelay: number;
  idlePollDelay: number;
  errorRetryDelay: number;
  maxConcurrentPolls: number;
}

export interface CopilotCliConfig {
  enableFullCliTest: boolean;
}

export interface BotConfig {
  jules: JulesApiConfig;
  aiSdk: AiSdkConfig;
  messageContext: MessageContextConfig;
  polling: PollingConfig;
  github: GitHubApiConfig;
  longPolling: LongPollingConfig;
  copilotCli: CopilotCliConfig;
  activityFilter: string[];
  ownerId: string;
}

function getBotConfig(): BotConfig {
  return {
    jules: {
      baseUrl: 'https://jules.googleapis.com/v1alpha',
      apiKey: process.env.JULES_API_KEY || '',
      timeout: 30000,
      retries: 3,
      retryDelay: 1000,
    },
    aiSdk: {
      model: 'gpt-4.1',
      temperature: 0.7,
      maxTokens: 4096,
    },
    messageContext: {
      maxMessages: 20,
      maxMessageLength: 2000,
    },
    polling: {
      sessionUpdateInterval: 30000,
      activityCheckInterval: 60000,
      maxConcurrentPolls: 5,
    },
    github: {
      timeout: 10000,
      rateLimit: {
        maxRequests: 5000,
        windowMs: 3600000,
      },
    },
    longPolling: {
      initialPollDelay: 2000,
      activePollDelay: 3000,
      moderatePollDelay: 8000,
      idlePollDelay: 15000,
      errorRetryDelay: 5000,
      maxConcurrentPolls: 50,
    },
    copilotCli: {
      enableFullCliTest: false,
    },
    // Refer to docs/activity-filter.md for the activity filter options
    activityFilter: ['sessionCompleted', 'sessionFailed'],
    ownerId: process.env.BOT_OWNER_ID || '',
  };
}

export const botConfig: BotConfig = new Proxy({} as BotConfig, {
  get(target, prop) {
    const config = getBotConfig();
    return config[prop as keyof BotConfig];
  },
});
