/**
 * Official OpenClaw - Cloudflare Worker
 *
 * A full-stack agentic AI assistant running on Cloudflare Workers with:
 * - Workers AI for built-in coding & general-purpose models
 * - KV storage for persistence
 * - Durable Objects for stateful sessions
 * - WebSocket support for real-time chat
 * - Browser rendering for web automation
 * - Cron triggers for scheduled tasks
 */

import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { ChatSession } from './durable-objects/ChatSession';
import { TaskRunner } from './durable-objects/TaskRunner';
import { chatRoutes } from './api/chat';
import { skillRoutes } from './api/skills';
import { taskRoutes } from './api/tasks';
import { memoryRoutes } from './api/memory';
import { modelRoutes } from './api/models';
import { webSearchRoutes } from './api/websearch';
import { browserRoutes } from './api/browser';
import { systemRoutes } from './api/system';
import { handleScheduled } from './cron/scheduler';

export { ChatSession, TaskRunner };

type Env = {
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

const app = new Hono<{ Bindings: Env }>();

// Global middleware
app.use('*', logger());
app.use('*', cors({
  origin: '*',
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization'],
}));

// Health check
app.get('/health', (c) => c.json({
  status: 'ok',
  service: c.env.APP_NAME,
  version: c.env.APP_VERSION,
  timestamp: new Date().toISOString(),
  models: {
    coding: c.env.DEFAULT_CODING_MODEL,
    general: c.env.DEFAULT_GENERAL_MODEL,
    embedding: c.env.DEFAULT_EMBEDDING_MODEL,
  },
}));

// API routes
app.route('/api/chat', chatRoutes);
app.route('/api/skills', skillRoutes);
app.route('/api/tasks', taskRoutes);
app.route('/api/memory', memoryRoutes);
app.route('/api/models', modelRoutes);
app.route('/api/websearch', webSearchRoutes);
app.route('/api/browser', browserRoutes);
app.route('/api/system', systemRoutes);

// WebSocket upgrade for real-time chat
app.get('/ws', async (c) => {
  const upgradeHeader = c.req.header('Upgrade');
  if (upgradeHeader !== 'websocket') {
    return c.json({ error: 'Expected WebSocket upgrade' }, 400);
  }

  const id = c.env.CHAT_SESSION.idFromName('default-session');
  const obj = c.env.CHAT_SESSION.get(id);
  return obj.fetch(c.req.raw);
});

// Catch-all: serve static assets from /public
app.all('*', async (c) => {
  const url = new URL(c.req.url);

  // Try to serve from ASSETS binding
  try {
    const response = await c.env.ASSETS.fetch(c.req.raw);
    if (response.status !== 404) {
      return response;
    }
  } catch {}

  // Fallback to index.html for SPA routing
  const indexUrl = new URL('/', url.origin);
  try {
    return await c.env.ASSETS.fetch(new Request(indexUrl.toString()));
  } catch {
    return c.text('OpenClaw is running', 200);
  }
});

export default {
  fetch: app.fetch,
  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(handleScheduled(env, controller));
  },
};
