/**
 * ChatSession Durable Object - Manages stateful WebSocket chat sessions
 * with persistent conversation history in SQLite
 */

import type { Env, ChatMessage, ChatConversation } from '../types';

export class ChatSession implements DurableObject {
  private state: DurableObjectState;
  private env: Env;
  private sessions: Map<string, WebSocket> = new Map();

  constructor(state: DurableObjectState, env: Env) {
    this.state = state;
    this.env = env;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    // WebSocket upgrade
    if (request.headers.get('Upgrade') === 'websocket') {
      return this.handleWebSocket(request);
    }

    // REST API for chat sessions
    if (url.pathname === '/conversations' && request.method === 'GET') {
      return this.listConversations();
    }

    if (url.pathname === '/conversations' && request.method === 'POST') {
      return this.createConversation(request);
    }

    if (url.pathname.startsWith('/conversations/') && request.method === 'GET') {
      const id = url.pathname.split('/').pop()!;
      return this.getConversation(id);
    }

    if (url.pathname.startsWith('/conversations/') && request.method === 'DELETE') {
      const id = url.pathname.split('/').pop()!;
      return this.deleteConversation(id);
    }

    return new Response('Not found', { status: 404 });
  }

  private async handleWebSocket(request: Request): Promise<Response> {
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    server.accept();
    const sessionId = crypto.randomUUID();
    this.sessions.set(sessionId, server);

    server.addEventListener('message', async (event) => {
      try {
        const data = JSON.parse(event.data as string);
        await this.handleMessage(server, data);
      } catch (error) {
        server.send(JSON.stringify({
          type: 'error',
          error: error instanceof Error ? error.message : 'Invalid message',
        }));
      }
    });

    server.addEventListener('close', () => {
      this.sessions.delete(sessionId);
    });

    return new Response(null, {
      status: 101,
      webSocket: client,
    });
  }

  private async handleMessage(ws: WebSocket, data: any) {
    const { type, payload } = data;

    switch (type) {
      case 'chat': {
        ws.send(JSON.stringify({ type: 'typing', state: true }));

        const { AI } = this.env;
        const { messages, model, conversationId } = payload;

        // Select model based on type
        const modelId = model === 'coding'
          ? this.env.DEFAULT_CODING_MODEL
          : this.env.DEFAULT_GENERAL_MODEL;

        const systemPrompt = model === 'coding'
          ? 'You are OpenClaw Coding AI. Write clean, production-ready code with explanations.'
          : 'You are OpenClaw AI assistant. Help users accomplish tasks effectively.';

        try {
          const aiMessages = [
            { role: 'system', content: systemPrompt },
            ...messages.map((m: any) => ({ role: m.role, content: m.content })),
          ];

          const response = await AI.run(modelId, {
            messages: aiMessages,
            max_tokens: model === 'coding' ? 2048 : 1024,
            temperature: model === 'coding' ? 0.3 : 0.7,
          });

          const assistantMessage: ChatMessage = {
            id: crypto.randomUUID(),
            role: 'assistant',
            content: response.response || '',
            model: modelId,
            timestamp: new Date().toISOString(),
            metadata: { usage: response.usage },
          };

          // Save to KV
          if (conversationId) {
            await this.saveMessage(conversationId, assistantMessage);
          }

          ws.send(JSON.stringify({
            type: 'chat',
            payload: assistantMessage,
          }));
        } catch (error) {
          ws.send(JSON.stringify({
            type: 'error',
            error: error instanceof Error ? error.message : 'AI model error',
          }));
        }

        ws.send(JSON.stringify({ type: 'typing', state: false }));
        break;
      }

      case 'ping':
        ws.send(JSON.stringify({ type: 'pong' }));
        break;

      default:
        ws.send(JSON.stringify({ type: 'error', error: `Unknown message type: ${type}` }));
    }
  }

  private async saveMessage(conversationId: string, message: ChatMessage) {
    const key = `conversation:${conversationId}`;
    const existing = await this.env.OPENCLAW_KV.get(key, 'json') as ChatConversation | null;

    if (existing) {
      existing.messages.push(message);
      existing.updatedAt = new Date().toISOString();
      await this.env.OPENCLAW_KV.put(key, JSON.stringify(existing));
    }
  }

  private async listConversations(): Promise<Response> {
    const list = await this.env.OPENCLAW_KV.list({ prefix: 'conversation:' });
    const conversations = [];

    for (const key of list.keys) {
      const data = await this.env.OPENCLAW_KV.get(key.name, 'json') as ChatConversation;
      if (data) {
        conversations.push({
          id: data.id,
          title: data.title,
          model: data.model,
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
          messageCount: data.messages.length,
        });
      }
    }

    return Response.json(conversations);
  }

  private async createConversation(request: Request): Promise<Response> {
    const body = await request.json() as { title?: string; model?: string };
    const conversation: ChatConversation = {
      id: crypto.randomUUID(),
      title: body.title || 'New Chat',
      messages: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      model: body.model || 'general',
    };

    await this.env.OPENCLAW_KV.put(
      `conversation:${conversation.id}`,
      JSON.stringify(conversation)
    );

    return Response.json(conversation, { status: 201 });
  }

  private async getConversation(id: string): Promise<Response> {
    const data = await this.env.OPENCLAW_KV.get(`conversation:${id}`, 'json');
    if (!data) return new Response('Not found', { status: 404 });
    return Response.json(data);
  }

  private async deleteConversation(id: string): Promise<Response> {
    await this.env.OPENCLAW_KV.delete(`conversation:${id}`);
    return new Response(null, { status: 204 });
  }
}
