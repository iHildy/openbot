interface PendingData {
  suggestion: {
    repo: string;
    branch: string;
    reasoning: string;
    confidence: number;
    alternatives: Array<{ repo: string; branch: string; reasoning: string }>;
  };
  task: string;
  autoApprove: boolean;
  autoPr: boolean;
  guildName: string;
  channelName: string;
  channelDescription: string;
  messages: string[];
}

export const pendingConfirmations = new Map<string, PendingData>();
