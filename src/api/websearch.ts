/**
 * Web Search API Routes - AI-powered web search using Workers AI
 */

import { Hono } from 'hono';
import type { Env } from '../types';

export const webSearchRoutes = new Hono<{ Bindings: Env }>();

// Perform a web search
webSearchRoutes.post('/', async (c) => {
  const { query, numResults } = await c.req.json();

  if (!query) {
    return c.json({ error: 'Query is required' }, 400);
  }

  // Use AI to generate a comprehensive response based on the query
  // In production, this would integrate with a real search API
  try {
    const response = await c.env.AI.run(c.env.DEFAULT_GENERAL_MODEL, {
      messages: [
        {
          role: 'system',
          content: 'You are a search assistant. Provide comprehensive, accurate, and up-to-date information about the query. Include relevant facts, figures, and context. Format your response clearly.',
        },
        {
          role: 'user',
          content: `Search query: ${query}\n\nProvide comprehensive information about this topic.`,
        },
      ],
      max_tokens: 1024,
    });

    return c.json({
      query,
      results: [{
        title: `AI Search: ${query}`,
        content: response.response,
        model: c.env.DEFAULT_GENERAL_MODEL,
        timestamp: new Date().toISOString(),
      }],
    });
  } catch (error) {
    return c.json({
      error: 'Search failed',
      details: error instanceof Error ? error.message : 'Unknown error',
    }, 500);
  }
});

// Search and summarize
webSearchRoutes.post('/summarize', async (c) => {
  const { query, context } = await c.req.json();

  if (!query) {
    return c.json({ error: 'Query is required' }, 400);
  }

  try {
    const response = await c.env.AI.run(c.env.DEFAULT_GENERAL_MODEL, {
      messages: [
        {
          role: 'system',
          content: 'Search for information and provide a concise, well-structured summary. Include key points and relevant details.',
        },
        {
          role: 'user',
          content: context
            ? `Context: ${context}\n\nSearch and summarize: ${query}`
            : `Search and summarize: ${query}`,
        },
      ],
      max_tokens: 1024,
    });

    return c.json({
      query,
      summary: response.response,
      model: c.env.DEFAULT_GENERAL_MODEL,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return c.json({
      error: 'Search summarize failed',
      details: error instanceof Error ? error.message : 'Unknown error',
    }, 500);
  }
});
