# Official OpenClaw

**The AI that actually does things** — deployed on Cloudflare Workers with built-in AI models.

## Features

- 🤖 **Two Built-in AI Models** — DeepSeek R1 (coding) + Llama 3.1 8B (general)
- 💬 **Real-time Chat** — WebSocket-powered chat interface
- ⚡ **12 Built-in Skills** — Web search, code generation, browser automation, and more
- 📋 **Autonomous Tasks** — Create, execute, and monitor multi-step tasks
- 🧠 **Persistent Memory** — Semantic search across stored information
- 🌐 **Browser Automation** — Web scraping and form filling via Cloudflare Browser Rendering
- ⏰ **Cron Tasks** — Scheduled maintenance and task execution
- 🔒 **Secure** — Cloudflare Access integration, token-based auth

## AI Models

| Model | Type | Use Case |
|-------|------|----------|
| DeepSeek R1 Distill 1.5B | Coding | Code generation, debugging, autonomous workflows |
| Llama 3.1 8B Instruct | General | Conversation, analysis, writing, general tasks |
| BGE Small EN | Embedding | Semantic search, memory retrieval |

## Quick Deploy

```bash
# Install dependencies
npm install

# Build frontend
npm run build:client

# Create KV namespace
npx wrangler kv namespace create OPENCLAW_KV

# Deploy
npx wrangler deploy
```

## API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/chat` | POST | Send a chat message to AI |
| `/api/chat/stream` | POST | Stream a chat response (SSE) |
| `/api/chat/conversations` | GET/POST | List or create conversations |
| `/api/skills` | GET | List all skills |
| `/api/skills/:id/execute` | POST | Execute a skill |
| `/api/tasks` | GET/POST | List or create tasks |
| `/api/tasks/:id/execute` | POST | Execute a task |
| `/api/memory` | GET/POST | List or store memories |
| `/api/memory/search` | POST | Search memories (semantic) |
| `/api/models` | GET | List available models |
| `/api/models/test` | POST | Test a model |
| `/api/websearch` | POST | AI-powered web search |
| `/api/system/info` | GET | System information |
| `/api/system/stats` | GET | Usage statistics |
| `/ws` | WebSocket | Real-time chat |

## Environment Variables

Set via `wrangler secret put`:

- `GATEWAY_TOKEN` — Authentication token (auto-generated on deploy)
- `ANTHROPIC_API_KEY` — Optional, for enhanced AI via Anthropic
- `OPENAI_API_KEY` — Optional, for enhanced AI via OpenAI

## License

Apache-2.0
