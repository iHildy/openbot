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
}

export interface GitHubApiConfig {
  timeout: number;
  rateLimit: {
    maxRequests: number;
    windowMs: number;
  };
}

export interface BotConfig {
  jules: JulesApiConfig;
  aiSdk: AiSdkConfig;
  messageContext: MessageContextConfig;
  polling: PollingConfig;
  github: GitHubApiConfig;
}

export const botConfig: BotConfig = {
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
  },
  github: {
    timeout: 10000,
    rateLimit: {
      maxRequests: 5000,
      windowMs: 3600000,
    },
  },
};
