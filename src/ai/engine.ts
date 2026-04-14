/**
 * AI Engine - Manages Workers AI models for coding and general tasks
 *
 * Two built-in models:
 * 1. Coding Model (@cf/deepseek-ai/deepseek-r1-distill-qwen-1.5b) - for code generation, debugging, autonomous workflows
 * 2. General Model (@cf/meta/llama-3.1-8b-instruct) - for conversation, analysis, general tasks
 * 3. Embedding Model (@cf/baai/bge-small-en-v1.5) - for semantic search and memory
 */

import type { Env, ChatMessage, WorkerAIResponse } from '../types';

const SYSTEM_PROMPTS = {
  coding: `You are OpenClaw's Coding AI — a highly capable autonomous coding assistant running on Cloudflare Workers. You excel at:
- Writing, debugging, and refactoring code in any language
- Analyzing complex codebases and suggesting improvements
- Generating complete applications, APIs, and microservices
- Creating tests, documentation, and deployment configs
- Planning and executing multi-step coding workflows
- Working with databases, APIs, and cloud services

Always provide complete, production-ready code. Use markdown code blocks with language identifiers. Be thorough and explain your reasoning.`,

  general: `You are OpenClaw — an advanced AI assistant running on Cloudflare Workers. You are:
- Knowledgeable across all domains
- Helpful, accurate, and thorough in your responses
- Capable of web search, browser automation, and task execution
- Equipped with persistent memory and skill systems
- Designed for autonomous task completion

You help users accomplish real tasks, not just answer questions. Be proactive in suggesting solutions and next steps. Format responses clearly using markdown when appropriate.`,

  autonomous: `You are OpenClaw's Autonomous Agent — a self-directed AI that plans and executes complex multi-step tasks. You:
- Break large tasks into manageable steps
- Execute steps sequentially, adapting as needed
- Use available tools (web search, browser, code execution) to complete tasks
- Report progress and results clearly
- Handle errors gracefully and retry when appropriate

Always think step-by-step. Plan before acting. Verify results after completion.`,
};

export class AIEngine {
  private env: Env;

  constructor(env: Env) {
    this.env = env;
  }

  /**
   * Generate a response using the coding model
   */
  async codingChat(
    messages: ChatMessage[],
    options?: { maxTokens?: number; temperature?: number }
  ): Promise<WorkerAIResponse> {
    const systemMessage: ChatMessage = {
      id: 'system',
      role: 'system',
      content: SYSTEM_PROMPTS.coding,
      timestamp: new Date().toISOString(),
    };

    const aiMessages = [systemMessage, ...messages].map(m => ({
      role: m.role,
      content: m.content,
    }));

    const response = await this.env.AI.run(this.env.DEFAULT_CODING_MODEL, {
      messages: aiMessages,
      max_tokens: options?.maxTokens || 2048,
      temperature: options?.temperature || 0.3,
    });

    return {
      response: response.response || '',
      model: this.env.DEFAULT_CODING_MODEL,
      usage: response.usage,
    };
  }

  /**
   * Generate a response using the general model
   */
  async generalChat(
    messages: ChatMessage[],
    options?: { maxTokens?: number; temperature?: number }
  ): Promise<WorkerAIResponse> {
    const systemMessage: ChatMessage = {
      id: 'system',
      role: 'system',
      content: SYSTEM_PROMPTS.general,
      timestamp: new Date().toISOString(),
    };

    const aiMessages = [systemMessage, ...messages].map(m => ({
      role: m.role,
      content: m.content,
    }));

    const response = await this.env.AI.run(this.env.DEFAULT_GENERAL_MODEL, {
      messages: aiMessages,
      max_tokens: options?.maxTokens || 1024,
      temperature: options?.temperature || 0.7,
    });

    return {
      response: response.response || '',
      model: this.env.DEFAULT_GENERAL_MODEL,
      usage: response.usage,
    };
  }

  /**
   * Generate an autonomous task response using the coding model with planning
   */
  async autonomousChat(
    messages: ChatMessage[],
    task?: string
  ): Promise<WorkerAIResponse> {
    const systemMessage: ChatMessage = {
      id: 'system',
      role: 'system',
      content: SYSTEM_PROMPTS.autonomous + (task ? `\n\nCurrent Task: ${task}` : ''),
      timestamp: new Date().toISOString(),
    };

    const aiMessages = [systemMessage, ...messages].map(m => ({
      role: m.role,
      content: m.content,
    }));

    const response = await this.env.AI.run(this.env.DEFAULT_CODING_MODEL, {
      messages: aiMessages,
      max_tokens: 4096,
      temperature: 0.2,
    });

    return {
      response: response.response || '',
      model: this.env.DEFAULT_CODING_MODEL,
      usage: response.usage,
    };
  }

  /**
   * Generate embeddings for semantic search / memory
   */
  async embed(text: string): Promise<number[]> {
    const response = await this.env.AI.run(this.env.DEFAULT_EMBEDDING_MODEL, {
      text,
    });

    return response.data?.[0] || [];
  }

  /**
   * Smart routing - automatically choose the best model based on input
   */
  async smartChat(
    messages: ChatMessage[],
    options?: { maxTokens?: number; temperature?: number }
  ): Promise<WorkerAIResponse> {
    const lastMessage = messages[messages.length - 1];
    const content = lastMessage?.content?.toLowerCase() || '';

    // Detect coding-related queries
    const codingKeywords = [
      'code', 'function', 'debug', 'fix', 'implement', 'refactor',
      'api', 'database', 'sql', 'deploy', 'build', 'test', 'git',
      'class', 'method', 'variable', 'error', 'exception', 'bug',
      'script', 'program', 'algorithm', 'typescript', 'javascript',
      'python', 'rust', 'go', 'html', 'css', 'react', 'node',
      'workflow', 'automate', 'autonomous', 'pipeline', 'ci/cd',
    ];

    const isCodingQuery = codingKeywords.some(kw => content.includes(kw));

    if (isCodingQuery) {
      return this.codingChat(messages, options);
    }
    return this.generalChat(messages, options);
  }
}
