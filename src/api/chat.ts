/**
 * Chat API Routes - Handles AI chat interactions with model routing
 */

import { Hono } from 'hono';
import type { Env, ChatMessage } from '../types';
import { AIEngine } from '../ai/engine';

export const chatRoutes = new Hono<{ Bindings: Env }>();

// Send a chat message and get AI response
chatRoutes.post('/', async (c) => {
  const { messages, model, conversationId } = await c.req.json();

  if (!messages || !Array.isArray(messages) || messages.length === 0) {
    return c.json({ error: 'Messages array is required' }, 400);
  }

  const ai = new AIEngine(c.env);
  let response;

  try {
    switch (model) {
      case 'coding':
        response = await ai.codingChat(messages as ChatMessage[]);
        break;
      case 'autonomous':
        response = await ai.autonomousChat(messages as ChatMessage[]);
        break;
      case 'general':
        response = await ai.generalChat(messages as ChatMessage[]);
        break;
      default:
        response = await ai.smartChat(messages as ChatMessage[]);
    }
  } catch (error) {
    console.error('AI chat error:', error);
    return c.json({
      error: 'AI model error',
      details: error instanceof Error ? error.message : 'Unknown error',
    }, 500);
  }

  // Save to conversation if ID provided
  if (conversationId) {
    const assistantMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'assistant',
      content: response.response,
      model: response.model,
      timestamp: new Date().toISOString(),
      metadata: { usage: response.usage },
    };

    const key = `conversation:${conversationId}`;
    const existing = await c.env.OPENCLAW_KV.get(key, 'json') as any;

    if (existing) {
      existing.messages.push(
        ...messages.map((m: any) => ({
          ...m,
          id: m.id || crypto.randomUUID(),
          timestamp: m.timestamp || new Date().toISOString(),
        })),
        assistantMsg
      );
      existing.updatedAt = new Date().toISOString();
      await c.env.OPENCLAW_KV.put(key, JSON.stringify(existing));
    }
  }

  return c.json({
    id: crypto.randomUUID(),
    role: 'assistant',
    content: response.response,
    model: response.model,
    timestamp: new Date().toISOString(),
    usage: response.usage,
  });
});

// Stream a chat response (SSE)
chatRoutes.post('/stream', async (c) => {
  const { messages, model } = await c.req.json();

  if (!messages || !Array.isArray(messages)) {
    return c.json({ error: 'Messages array is required' }, 400);
  }

  const modelId = model === 'coding'
    ? c.env.DEFAULT_CODING_MODEL
    : c.env.DEFAULT_GENERAL_MODEL;

  const systemPrompt = model === 'coding'
    ? 'You are OpenClaw Coding AI. Write clean, production-ready code with explanations.'
    : 'You are OpenClaw AI assistant. Help users accomplish tasks effectively.';

  const aiMessages = [
    { role: 'system', content: systemPrompt },
    ...messages.map((m: any) => ({ role: m.role, content: m.content })),
  ];

  try {
    const stream = await c.env.AI.run(modelId, {
      messages: aiMessages,
      max_tokens: model === 'coding' ? 2048 : 1024,
      stream: true,
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    });
  } catch (error) {
    return c.json({ error: 'Stream error', details: error instanceof Error ? error.message : 'Unknown' }, 500);
  }
});

// List conversations
chatRoutes.get('/conversations', async (c) => {
  const list = await c.env.OPENCLAW_KV.list({ prefix: 'conversation:' });
  const conversations = [];

  for (const key of list.keys) {
    const data = await c.env.OPENCLAW_KV.get(key.name, 'json') as any;
    if (data) {
      conversations.push({
        id: data.id,
        title: data.title,
        model: data.model,
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
        messageCount: data.messages?.length || 0,
      });
    }
  }

  return c.json(conversations);
});

// Create a new conversation
chatRoutes.post('/conversations', async (c) => {
  const { title, model } = await c.req.json();

  const conversation = {
    id: crypto.randomUUID(),
    title: title || 'New Chat',
    messages: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    model: model || 'general',
  };

  await c.env.OPENCLAW_KV.put(
    `conversation:${conversation.id}`,
    JSON.stringify(conversation)
  );

  return c.json(conversation, 201);
});

// Get a specific conversation
chatRoutes.get('/conversations/:id', async (c) => {
  const id = c.req.param('id');
  const data = await c.env.OPENCLAW_KV.get(`conversation:${id}`, 'json');

  if (!data) return c.json({ error: 'Conversation not found' }, 404);
  return c.json(data);
});

// Delete a conversation
chatRoutes.delete('/conversations/:id', async (c) => {
  const id = c.req.param('id');
  await c.env.OPENCLAW_KV.delete(`conversation:${id}`);
  return c.json({ success: true });
});
