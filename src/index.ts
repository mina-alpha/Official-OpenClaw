/**
 * Official OpenClaw - Cloudflare Worker
 *
 * Full-stack agentic AI assistant on Cloudflare Workers with:
 * - Workers AI for built-in coding & general-purpose models
 * - Durable Objects with SQLite for persistent storage
 * - Real-time chat with AI model routing
 * - 12 built-in skills
 * - Autonomous task execution
 */

import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { DataStore } from './durable-objects/DataStore';

export { DataStore };

type Env = {
  AI: any;
  ASSETS: Fetcher;
  DATA_STORE: DurableObjectNamespace;
  APP_VERSION: string;
  APP_NAME: string;
  DEFAULT_CODING_MODEL: string;
  DEFAULT_GENERAL_MODEL: string;
  DEFAULT_EMBEDDING_MODEL: string;
};

const app = new Hono<{ Bindings: Env }>();

// Global middleware
app.use('*', logger());
app.use('*', cors({
  origin: '*',
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization'],
}));

// Helper: Get the DataStore DO
function getStore(env: Env): DurableObjectStub {
  const id = env.DATA_STORE.idFromName('official-openclaw-store');
  return env.DATA_STORE.get(id);
}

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

// ============================================================
// CHAT API
// ============================================================

const SYSTEM_PROMPTS: Record<string, string> = {
  coding: `You are OpenClaw's Coding AI — a highly capable autonomous coding assistant running on Cloudflare Workers. You excel at:
- Writing, debugging, and refactoring code in any language
- Analyzing complex codebases and suggesting improvements
- Generating complete applications, APIs, and microservices
- Creating tests, documentation, and deployment configs
- Planning and executing multi-step coding workflows

Always provide complete, production-ready code. Use markdown code blocks with language identifiers.`,
  general: `You are OpenClaw — an advanced AI assistant running on Cloudflare Workers. You are:
- Knowledgeable across all domains
- Helpful, accurate, and thorough
- Capable of web search, browser automation, and task execution
- Equipped with persistent memory and skill systems
- Designed for autonomous task completion

Format responses clearly using markdown when appropriate.`,
  autonomous: `You are OpenClaw's Autonomous Agent — a self-directed AI that plans and executes complex multi-step tasks. Break large tasks into manageable steps, execute sequentially, adapt as needed, and report progress clearly.`,
};

app.post('/api/chat', async (c) => {
  const { messages, model, conversationId } = await c.req.json();

  if (!messages || !Array.isArray(messages) || messages.length === 0) {
    return c.json({ error: 'Messages array is required' }, 400);
  }

  const modelType = model || 'auto';
  let modelId: string;
  let systemPrompt: string;

  if (modelType === 'coding') {
    modelId = c.env.DEFAULT_CODING_MODEL;
    systemPrompt = SYSTEM_PROMPTS.coding;
  } else if (modelType === 'autonomous') {
    modelId = c.env.DEFAULT_CODING_MODEL;
    systemPrompt = SYSTEM_PROMPTS.autonomous;
  } else if (modelType === 'general') {
    modelId = c.env.DEFAULT_GENERAL_MODEL;
    systemPrompt = SYSTEM_PROMPTS.general;
  } else {
    const lastMsg = messages[messages.length - 1]?.content?.toLowerCase() || '';
    const codingKeywords = ['code', 'function', 'debug', 'fix', 'implement', 'api', 'database', 'deploy', 'build', 'test', 'script', 'program', 'algorithm', 'typescript', 'javascript', 'python', 'workflow', 'automate'];
    const isCoding = codingKeywords.some(kw => lastMsg.includes(kw));
    modelId = isCoding ? c.env.DEFAULT_CODING_MODEL : c.env.DEFAULT_GENERAL_MODEL;
    systemPrompt = isCoding ? SYSTEM_PROMPTS.coding : SYSTEM_PROMPTS.general;
  }

  try {
    const aiMessages = [
      { role: 'system', content: systemPrompt },
      ...messages.map((m: any) => ({ role: m.role, content: m.content })),
    ];

    const response = await c.env.AI.run(modelId, {
      messages: aiMessages,
      max_tokens: modelType === 'coding' || modelType === 'autonomous' ? 2048 : 1024,
      temperature: modelType === 'coding' ? 0.3 : 0.7,
    });

    const assistantMsg = {
      id: crypto.randomUUID(),
      role: 'assistant',
      content: response.response || '',
      model: modelId,
      timestamp: new Date().toISOString(),
      usage: response.usage,
    };

    // Save to conversation in DO
    if (conversationId) {
      const store = getStore(c.env);
      await store.fetch(new Request('http://do/conversations/' + conversationId + '/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: [...messages, assistantMsg] }),
      }));
    }

    return c.json(assistantMsg);
  } catch (error) {
    return c.json({
      error: 'AI model error',
      details: error instanceof Error ? error.message : 'Unknown error',
    }, 500);
  }
});

// Stream chat response
app.post('/api/chat/stream', async (c) => {
  const { messages, model } = await c.req.json();
  if (!messages || !Array.isArray(messages)) {
    return c.json({ error: 'Messages array is required' }, 400);
  }

  const modelId = model === 'coding' ? c.env.DEFAULT_CODING_MODEL : c.env.DEFAULT_GENERAL_MODEL;
  const systemPrompt = model === 'coding' ? SYSTEM_PROMPTS.coding : SYSTEM_PROMPTS.general;

  try {
    const stream = await c.env.AI.run(modelId, {
      messages: [
        { role: 'system', content: systemPrompt },
        ...messages.map((m: any) => ({ role: m.role, content: m.content })),
      ],
      max_tokens: model === 'coding' ? 2048 : 1024,
      stream: true,
    });

    return new Response(stream, {
      headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'Connection': 'keep-alive' },
    });
  } catch (error) {
    return c.json({ error: 'Stream error' }, 500);
  }
});

// List conversations
app.get('/api/chat/conversations', async (c) => {
  const store = getStore(c.env);
  const res = await store.fetch(new Request('http://do/conversations'));
  return new Response(res.body, { headers: { 'Content-Type': 'application/json' } });
});

// Create conversation
app.post('/api/chat/conversations', async (c) => {
  const body = await c.req.json();
  const store = getStore(c.env);
  const res = await store.fetch(new Request('http://do/conversations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }));
  return new Response(res.body, { status: 201, headers: { 'Content-Type': 'application/json' } });
});

// Get conversation
app.get('/api/chat/conversations/:id', async (c) => {
  const store = getStore(c.env);
  const res = await store.fetch(new Request(`http://do/conversations/${c.req.param('id')}`));
  return new Response(res.body, { headers: { 'Content-Type': 'application/json' } });
});

// Delete conversation
app.delete('/api/chat/conversations/:id', async (c) => {
  const store = getStore(c.env);
  const res = await store.fetch(new Request(`http://do/conversations/${c.req.param('id')}`, { method: 'DELETE' }));
  return new Response(res.body, { headers: { 'Content-Type': 'application/json' } });
});

// ============================================================
// SKILLS API
// ============================================================

const BUILT_IN_SKILLS = [
  { id: 'web-search', name: 'Web Search', description: 'Search the web for real-time information using AI-powered search', category: 'information', version: '1.0.0', enabled: true },
  { id: 'code-generator', name: 'Code Generator', description: 'Generate production-ready code in any programming language using the coding AI model', category: 'development', version: '1.0.0', enabled: true },
  { id: 'browser-automation', name: 'Browser Automation', description: 'Automate web browsing tasks using Cloudflare Browser Rendering', category: 'automation', version: '1.0.0', enabled: true },
  { id: 'task-planner', name: 'Task Planner', description: 'Break complex tasks into manageable steps and execute autonomously', category: 'productivity', version: '1.0.0', enabled: true },
  { id: 'memory-manager', name: 'Memory Manager', description: 'Store and retrieve information with semantic search across conversations', category: 'core', version: '1.0.0', enabled: true },
  { id: 'email-draft', name: 'Email Drafter', description: 'Compose professional emails based on context and requirements', category: 'communication', version: '1.0.0', enabled: true },
  { id: 'data-analyzer', name: 'Data Analyzer', description: 'Analyze data, generate insights, and create visualizations', category: 'analysis', version: '1.0.0', enabled: true },
  { id: 'api-builder', name: 'API Builder', description: 'Design and generate REST APIs with schemas, handlers, and documentation', category: 'development', version: '1.0.0', enabled: true },
  { id: 'document-writer', name: 'Document Writer', description: 'Generate reports, articles, and documentation with proper formatting', category: 'writing', version: '1.0.0', enabled: true },
  { id: 'workflow-engine', name: 'Workflow Engine', description: 'Create and run multi-step automated workflows with conditional logic', category: 'automation', version: '1.0.0', enabled: true },
  { id: 'translator', name: 'Translator', description: 'Translate text between languages with context-aware accuracy', category: 'communication', version: '1.0.0', enabled: true },
  { id: 'summarizer', name: 'Summarizer', description: 'Summarize long texts, documents, or conversations into concise overviews', category: 'productivity', version: '1.0.0', enabled: true },
];

app.get('/api/skills', (c) => c.json(BUILT_IN_SKILLS));

app.get('/api/skills/:id', (c) => {
  const skill = BUILT_IN_SKILLS.find(s => s.id === c.req.param('id'));
  if (!skill) return c.json({ error: 'Skill not found' }, 404);
  return c.json(skill);
});

app.post('/api/skills/:id/execute', async (c) => {
  const skillId = c.req.param('id');
  const { input } = await c.req.json();
  const skill = BUILT_IN_SKILLS.find(s => s.id === skillId);

  if (!skill) return c.json({ error: 'Skill not found' }, 404);
  if (!input) return c.json({ error: 'Input is required' }, 400);

  const modelId = ['code-generator', 'api-builder', 'workflow-engine'].includes(skillId)
    ? c.env.DEFAULT_CODING_MODEL : c.env.DEFAULT_GENERAL_MODEL;

  try {
    const response = await c.env.AI.run(modelId, {
      messages: [
        { role: 'system', content: `You are executing the "${skill.name}" skill. ${skill.description}. Provide a thorough, high-quality response.` },
        { role: 'user', content: input },
      ],
      max_tokens: 2048,
    });

    return c.json({
      skillId, input,
      output: response.response,
      model: modelId,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return c.json({ error: 'Skill execution failed', details: error instanceof Error ? error.message : 'Unknown' }, 500);
  }
});

// ============================================================
// TASKS API
// ============================================================

app.post('/api/tasks', async (c) => {
  const { type, title, description, input } = await c.req.json();
  if (!title || !input) return c.json({ error: 'Title and input are required' }, 400);

  const store = getStore(c.env);
  const res = await store.fetch(new Request('http://do/tasks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type, title, description, input, codingModel: c.env.DEFAULT_CODING_MODEL, generalModel: c.env.DEFAULT_GENERAL_MODEL }),
  }));
  return new Response(res.body, { status: 201, headers: { 'Content-Type': 'application/json' } });
});

app.get('/api/tasks', async (c) => {
  const store = getStore(c.env);
  const res = await store.fetch(new Request('http://do/tasks'));
  return new Response(res.body, { headers: { 'Content-Type': 'application/json' } });
});

app.get('/api/tasks/:id', async (c) => {
  const store = getStore(c.env);
  const res = await store.fetch(new Request(`http://do/tasks/${c.req.param('id')}`));
  return new Response(res.body, { headers: { 'Content-Type': 'application/json' } });
});

app.post('/api/tasks/:id/execute', async (c) => {
  const taskId = c.req.param('id');
  const store = getStore(c.env);

  // Get task from DO
  const taskRes = await store.fetch(new Request(`http://do/tasks/${taskId}`));
  const task: any = await taskRes.json();

  if (task.error) return c.json(task, 404);
  if (task.status === 'running') return c.json({ error: 'Task already running' }, 409);

  // Mark as running in DO
  await store.fetch(new Request(`http://do/tasks/${taskId}/status`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'running' }),
  }));

  // Execute with AI in the Worker
  const modelId = task.type === 'coding' ? c.env.DEFAULT_CODING_MODEL : c.env.DEFAULT_GENERAL_MODEL;
  const systemPrompt = task.type === 'autonomous'
    ? SYSTEM_PROMPTS.autonomous
    : task.type === 'coding'
    ? SYSTEM_PROMPTS.coding
    : SYSTEM_PROMPTS.general;

  let output = '';
  let status = 'completed';
  let error = '';

  try {
    const response = await c.env.AI.run(modelId, {
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: task.input },
      ],
      max_tokens: task.type === 'coding' ? 4096 : 2048,
      temperature: task.type === 'coding' ? 0.2 : 0.5,
    });
    output = response.response || '';
  } catch (err) {
    status = 'failed';
    error = err instanceof Error ? err.message : 'Execution failed';
  }

  // Save result to DO
  const saveRes = await store.fetch(new Request(`http://do/tasks/${taskId}/result`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status, output, error }),
  }));
  const savedTask = await saveRes.json();
  return c.json(savedTask);
});

app.post('/api/tasks/:id/cancel', async (c) => {
  const store = getStore(c.env);
  const res = await store.fetch(new Request(`http://do/tasks/${c.req.param('id')}/cancel`, { method: 'POST' }));
  return new Response(res.body, { headers: { 'Content-Type': 'application/json' } });
});

app.delete('/api/tasks/:id', async (c) => {
  const store = getStore(c.env);
  const res = await store.fetch(new Request(`http://do/tasks/${c.req.param('id')}`, { method: 'DELETE' }));
  return new Response(res.body, { headers: { 'Content-Type': 'application/json' } });
});

// ============================================================
// MEMORY API
// ============================================================

app.post('/api/memory', async (c) => {
  const body = await c.req.json();
  if (!body.key || !body.value) return c.json({ error: 'Key and value are required' }, 400);

  const store = getStore(c.env);
  const res = await store.fetch(new Request('http://do/memory', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }));
  return new Response(res.body, { status: 201, headers: { 'Content-Type': 'application/json' } });
});

app.get('/api/memory', async (c) => {
  const category = c.req.query('category') || '';
  const store = getStore(c.env);
  const res = await store.fetch(new Request(`http://do/memory?category=${category}`));
  return new Response(res.body, { headers: { 'Content-Type': 'application/json' } });
});

app.post('/api/memory/search', async (c) => {
  const body = await c.req.json();
  if (!body.query) return c.json({ error: 'Query is required' }, 400);

  const store = getStore(c.env);
  const res = await store.fetch(new Request('http://do/memory/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }));
  return new Response(res.body, { headers: { 'Content-Type': 'application/json' } });
});

app.delete('/api/memory/:id', async (c) => {
  const store = getStore(c.env);
  const res = await store.fetch(new Request(`http://do/memory/${c.req.param('id')}`, { method: 'DELETE' }));
  return new Response(res.body, { headers: { 'Content-Type': 'application/json' } });
});

// ============================================================
// MODELS API
// ============================================================

const MODEL_LIST = [
  { id: '@cf/qwen/qwen2.5-coder-32b-instruct', name: 'Qwen 2.5 Coder 32B (Coding)', type: 'coding', description: 'Specialized coding model optimized for code generation, debugging, refactoring, and autonomous workflows. Excels at all programming languages and frameworks.', maxTokens: 4096 },
  { id: '@cf/meta/llama-3.1-8b-instruct', name: 'Llama 3.1 8B (General)', type: 'general', description: 'General-purpose instruction-following model for conversation, analysis, writing, and general task completion.', maxTokens: 2048 },
  { id: '@cf/microsoft/phi-2', name: 'Phi-2 (Worker AI)', type: 'general', description: 'Lightweight fast model for quick tasks, short responses, and real-time worker AI operations.', maxTokens: 1024 },
];

app.get('/api/models', (c) => c.json({
  models: MODEL_LIST,
  defaults: {
    coding: c.env.DEFAULT_CODING_MODEL,
    general: c.env.DEFAULT_GENERAL_MODEL,
    embedding: c.env.DEFAULT_EMBEDDING_MODEL,
  },
}));

app.post('/api/models/test', async (c) => {
  const { model, prompt } = await c.req.json();
  if (!prompt) return c.json({ error: 'Prompt is required' }, 400);

  const modelId = model || c.env.DEFAULT_GENERAL_MODEL;
  const start = Date.now();

  try {
    const response = await c.env.AI.run(modelId, {
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 256,
    });

    return c.json({
      model: modelId, response: response.response,
      usage: response.usage, latencyMs: Date.now() - start,
    });
  } catch (error) {
    return c.json({ error: 'Model test failed', details: error instanceof Error ? error.message : 'Unknown' }, 500);
  }
});

// ============================================================
// WEB SEARCH API
// ============================================================

app.post('/api/websearch', async (c) => {
  const { query } = await c.req.json();
  if (!query) return c.json({ error: 'Query is required' }, 400);

  try {
    const response = await c.env.AI.run(c.env.DEFAULT_GENERAL_MODEL, {
      messages: [
        { role: 'system', content: 'You are a search assistant. Provide comprehensive, accurate information. Format your response clearly.' },
        { role: 'user', content: `Search query: ${query}\n\nProvide comprehensive information about this topic.` },
      ],
      max_tokens: 1024,
    });

    return c.json({
      query,
      results: [{ title: `AI Search: ${query}`, content: response.response, model: c.env.DEFAULT_GENERAL_MODEL, timestamp: new Date().toISOString() }],
    });
  } catch (error) {
    return c.json({ error: 'Search failed' }, 500);
  }
});

// ============================================================
// SYSTEM API
// ============================================================

app.get('/api/system/info', (c) => c.json({
  name: c.env.APP_NAME,
  version: c.env.APP_VERSION,
  runtime: 'Cloudflare Workers',
  models: {
    coding: { id: c.env.DEFAULT_CODING_MODEL, description: 'Qwen 2.5 Coder - Code generation & autonomous workflows' },
    general: { id: c.env.DEFAULT_GENERAL_MODEL, description: 'Llama 3.1 8B - General-purpose instruction following' },
    worker: { id: '@cf/microsoft/phi-2', description: 'Phi-2 - Lightweight fast worker AI' },
  },
  features: [
    'Built-in AI Models (Coding + General + Worker)',
    'Real-time Chat with Model Routing',
    'Autonomous Task Execution',
    'Persistent Memory with Search (SQLite)',
    '12 Built-in Skills',
    'AI-Powered Web Search',
    'Custom Skill Creation',
  ],
}));

app.get('/api/system/stats', async (c) => {
  const store = getStore(c.env);
  const res = await store.fetch(new Request('http://do/stats'));
  return new Response(res.body, { headers: { 'Content-Type': 'application/json' } });
});

app.get('/api/system/config', (c) => c.json({
  models: { coding: c.env.DEFAULT_CODING_MODEL, general: c.env.DEFAULT_GENERAL_MODEL, embedding: c.env.DEFAULT_EMBEDDING_MODEL },
  features: { ai: true, webSearch: true, memory: true, skills: true },
}));

// ============================================================
// CATCH-ALL: Serve frontend
// ============================================================

app.all('*', async (c) => {
  try {
    const response = await c.env.ASSETS.fetch(c.req.raw);
    if (response.status !== 404) return response;
  } catch {}

  try {
    const indexUrl = new URL('/', new URL(c.req.url).origin);
    return await c.env.ASSETS.fetch(new Request(indexUrl.toString()));
  } catch {
    return c.text('OpenClaw is running', 200);
  }
});

export default app;
