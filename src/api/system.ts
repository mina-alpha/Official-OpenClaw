/**
 * System API Routes - System info, stats, and configuration
 */

import { Hono } from 'hono';
import type { Env } from '../types';

export const systemRoutes = new Hono<{ Bindings: Env }>();

// Get system information
systemRoutes.get('/info', (c) => {
  return c.json({
    name: c.env.APP_NAME,
    version: c.env.APP_VERSION,
    runtime: 'Cloudflare Workers',
    models: {
      coding: {
        id: c.env.DEFAULT_CODING_MODEL,
        description: 'DeepSeek R1 Distill - Optimized for code generation and autonomous workflows',
      },
      general: {
        id: c.env.DEFAULT_GENERAL_MODEL,
        description: 'Llama 3.1 8B - General-purpose instruction following',
      },
      embedding: {
        id: c.env.DEFAULT_EMBEDDING_MODEL,
        description: 'BGE Small - Semantic search and memory embeddings',
      },
    },
    features: [
      'Built-in AI Models (Coding + General)',
      'WebSocket Real-time Chat',
      'Autonomous Task Execution',
      'Persistent Memory with Semantic Search',
      '12 Built-in Skills',
      'Browser Automation',
      'Web Search',
      'Cron-based Scheduled Tasks',
      'Custom Skill Creation',
    ],
    timestamp: new Date().toISOString(),
  });
});

// Get usage statistics
systemRoutes.get('/stats', async (c) => {
  const conversationList = await c.env.OPENCLAW_KV.list({ prefix: 'conversation:' });
  const taskList = await c.env.OPENCLAW_KV.list({ prefix: 'task:' });
  const memoryList = await c.env.OPENCLAW_KV.list({ prefix: 'memory:' });

  return c.json({
    conversations: conversationList.keys.length,
    tasks: {
      total: taskList.keys.length,
    },
    memories: memoryList.keys.length,
    kvUsage: {
      note: 'Cloudflare KV free tier: 100K reads/day, 1K writes/day, 1GB storage',
    },
    timestamp: new Date().toISOString(),
  });
});

// Get configuration
systemRoutes.get('/config', (c) => {
  return c.json({
    models: {
      coding: c.env.DEFAULT_CODING_MODEL,
      general: c.env.DEFAULT_GENERAL_MODEL,
      embedding: c.env.DEFAULT_EMBEDDING_MODEL,
    },
    features: {
      ai: true,
      webSearch: true,
      browserAutomation: !!c.env.BROWSER,
      cronTasks: true,
      websockets: true,
      memory: true,
      skills: true,
    },
  });
});
