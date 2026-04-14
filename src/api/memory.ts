/**
 * Memory API Routes - Persistent memory with semantic search
 */

import { Hono } from 'hono';
import type { Env, MemoryEntry } from '../types';

export const memoryRoutes = new Hono<{ Bindings: Env }>();

// Store a memory entry
memoryRoutes.post('/', async (c) => {
  const { key, value, category } = await c.req.json();

  if (!key || !value) {
    return c.json({ error: 'Key and value are required' }, 400);
  }

  const entry: MemoryEntry = {
    id: crypto.randomUUID(),
    key,
    value,
    category: category || 'general',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    accessCount: 0,
  };

  // Generate embedding for semantic search
  try {
    const embeddingResponse = await c.env.AI.run(c.env.DEFAULT_EMBEDDING_MODEL, {
      text: `${key}: ${value}`,
    });
    entry.embedding = embeddingResponse.data?.[0];
  } catch {
    // Embedding is optional
  }

  await c.env.OPENCLAW_KV.put(`memory:${entry.id}`, JSON.stringify(entry));

  // Update memory index
  const index = await c.env.OPENCLAW_KV.get('memory_index', 'json') as string[] || [];
  index.push(entry.id);
  await c.env.OPENCLAW_KV.put('memory_index', JSON.stringify(index));

  return c.json(entry, 201);
});

// List all memory entries
memoryRoutes.get('/', async (c) => {
  const category = c.req.query('category');

  const index = await c.env.OPENCLAW_KV.get('memory_index', 'json') as string[] || [];
  const entries: MemoryEntry[] = [];

  for (const id of index) {
    const data = await c.env.OPENCLAW_KV.get(`memory:${id}`, 'json') as MemoryEntry;
    if (data && (!category || data.category === category)) {
      entries.push(data);
    }
  }

  return c.json(entries);
});

// Search memories (keyword-based, with optional semantic search)
memoryRoutes.post('/search', async (c) => {
  const { query, limit, semantic } = await c.req.json();

  if (!query) {
    return c.json({ error: 'Query is required' }, 400);
  }

  const index = await c.env.OPENCLAW_KV.get('memory_index', 'json') as string[] || [];
  const results: MemoryEntry[] = [];
  const maxResults = limit || 10;

  // Keyword search
  const queryLower = query.toLowerCase();
  for (const id of index) {
    if (results.length >= maxResults) break;
    const data = await c.env.OPENCLAW_KV.get(`memory:${id}`, 'json') as MemoryEntry;
    if (data && (
      data.key.toLowerCase().includes(queryLower) ||
      data.value.toLowerCase().includes(queryLower) ||
      data.category.toLowerCase().includes(queryLower)
    )) {
      results.push(data);
    }
  }

  // Semantic search (if enabled and keyword search didn't find enough)
  if (semantic && results.length < maxResults) {
    try {
      const queryEmbedding = await c.env.AI.run(c.env.DEFAULT_EMBEDDING_MODEL, {
        text: query,
      });
      const queryVec = queryEmbedding.data?.[0];

      if (queryVec) {
        const semanticResults: { entry: MemoryEntry; score: number }[] = [];

        for (const id of index) {
          const data = await c.env.OPENCLAW_KV.get(`memory:${id}`, 'json') as MemoryEntry;
          if (data?.embedding) {
            const score = cosineSimilarity(queryVec, data.embedding);
            if (score > 0.5) {
              semanticResults.push({ entry: data, score });
            }
          }
        }

        semanticResults.sort((a, b) => b.score - a.score);
        for (const r of semanticResults) {
          if (results.length >= maxResults) break;
          if (!results.find(e => e.id === r.entry.id)) {
            results.push(r.entry);
          }
        }
      }
    } catch {
      // Semantic search is optional
    }
  }

  return c.json(results);
});

// Get a specific memory entry
memoryRoutes.get('/:id', async (c) => {
  const id = c.req.param('id');
  const data = await c.env.OPENCLAW_KV.get(`memory:${id}`, 'json');

  if (!data) return c.json({ error: 'Memory not found' }, 404);

  // Increment access count
  const entry = data as MemoryEntry;
  entry.accessCount++;
  await c.env.OPENCLAW_KV.put(`memory:${id}`, JSON.stringify(entry));

  return c.json(entry);
});

// Delete a memory entry
memoryRoutes.delete('/:id', async (c) => {
  const id = c.req.param('id');
  await c.env.OPENCLAW_KV.delete(`memory:${id}`);

  // Remove from index
  const index = await c.env.OPENCLAW_KV.get('memory_index', 'json') as string[] || [];
  const updated = index.filter(i => i !== id);
  await c.env.OPENCLAW_KV.put('memory_index', JSON.stringify(updated));

  return c.json({ success: true });
});

// Helper: cosine similarity
function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0;
  let dot = 0, magA = 0, magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  magA = Math.sqrt(magA);
  magB = Math.sqrt(magB);
  if (magA === 0 || magB === 0) return 0;
  return dot / (magA * magB);
}
