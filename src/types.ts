export type Env = {
  AI: any;
  OPENCLAW_KV: KVNamespace;
  CHAT_SESSION: DurableObjectNamespace;
  TASK_RUNNER: DurableObjectNamespace;
  ASSETS: Fetcher;
  BROWSER: any;
  APP_VERSION: string;
  APP_NAME: string;
  DEFAULT_CODING_MODEL: string;
  DEFAULT_GENERAL_MODEL: string;
  DEFAULT_EMBEDDING_MODEL: string;
  GATEWAY_TOKEN?: string;
};

export interface ChatMessage {
  id: string;
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  model?: string;
  timestamp: string;
  metadata?: Record<string, any>;
}

export interface ChatConversation {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
  model: string;
}

export interface Skill {
  id: string;
  name: string;
  description: string;
  category: string;
  version: string;
  enabled: boolean;
  config?: Record<string, any>;
}

export interface Task {
  id: string;
  type: 'coding' | 'general' | 'autonomous' | 'workflow';
  title: string;
  description: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  model: string;
  input: string;
  output?: string;
  steps?: TaskStep[];
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  error?: string;
}

export interface TaskStep {
  id: string;
  name: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  output?: string;
  timestamp: string;
}

export interface MemoryEntry {
  id: string;
  key: string;
  value: string;
  category: string;
  embedding?: number[];
  createdAt: string;
  updatedAt: string;
  accessCount: number;
}

export interface ModelInfo {
  id: string;
  name: string;
  type: 'coding' | 'general' | 'embedding';
  description: string;
  maxTokens: number;
}

export interface WorkerAIResponse {
  response: string;
  model: string;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}
