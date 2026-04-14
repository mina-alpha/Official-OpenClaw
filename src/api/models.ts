/**
 * Models API Routes - Information about available AI models
 */

import { Hono } from 'hono';
import type { Env, ModelInfo } from '../types';

export const modelRoutes = new Hono<{ Bindings: Env }>();

const AVAILABLE_MODELS: ModelInfo[] = [
  {
    id: '@cf/deepseek-ai/deepseek-r1-distill-qwen-1.5b',
    name: 'DeepSeek R1 Distill (Coding)',
    type: 'coding',
    description: 'Optimized for code generation, debugging, and long autonomous workflows. Uses chain-of-thought reasoning for complex programming tasks.',
    maxTokens: 4096,
  },
  {
    id: '@cf/meta/llama-3.1-8b-instruct',
    name: 'Llama 3.1 8B (General)',
    type: 'general',
    description: 'General-purpose instruction-following model for conversation, analysis, writing, and general task completion.',
    maxTokens: 2048,
  },
  {
    id: '@cf/baai/bge-small-en-v1.5',
    name: 'BGE Small (Embedding)',
    type: 'embedding',
    description: 'Text embedding model for semantic search, memory retrieval, and similarity matching.',
    maxTokens: 512,
  },
];

// List available models
modelRoutes.get('/', (c) => {
  return c.json({
    models: AVAILABLE_MODELS,
    defaults: {
      coding: c.env.DEFAULT_CODING_MODEL,
      general: c.env.DEFAULT_GENERAL_MODEL,
      embedding: c.env.DEFAULT_EMBEDDING_MODEL,
    },
  });
});

// Get a specific model
modelRoutes.get('/:id', (c) => {
  const id = decodeURIComponent(c.req.param('id'));
  const model = AVAILABLE_MODELS.find(m => m.id === id);
  if (!model) return c.json({ error: 'Model not found' }, 404);
  return c.json(model);
});

// Test a model with a simple prompt
modelRoutes.post('/test', async (c) => {
  const { model, prompt } = await c.req.json();

  if (!prompt) return c.json({ error: 'Prompt is required' }, 400);

  const modelId = model || c.env.DEFAULT_GENERAL_MODEL;
  const startTime = Date.now();

  try {
    const response = await c.env.AI.run(modelId, {
      messages: [
        { role: 'user', content: prompt },
      ],
      max_tokens: 256,
    });

    const duration = Date.now() - startTime;

    return c.json({
      model: modelId,
      response: response.response,
      usage: response.usage,
      latencyMs: duration,
    });
  } catch (error) {
    return c.json({
      error: 'Model test failed',
      details: error instanceof Error ? error.message : 'Unknown error',
    }, 500);
  }
});
