/**
 * Skills API Routes - Manages OpenClaw skills and capabilities
 */

import { Hono } from 'hono';
import type { Env, Skill } from '../types';

export const skillRoutes = new Hono<{ Bindings: Env }>();

// Built-in skills
const BUILT_IN_SKILLS: Skill[] = [
  {
    id: 'web-search',
    name: 'Web Search',
    description: 'Search the web for real-time information using AI-powered search',
    category: 'information',
    version: '1.0.0',
    enabled: true,
  },
  {
    id: 'code-generator',
    name: 'Code Generator',
    description: 'Generate production-ready code in any programming language using the coding AI model',
    category: 'development',
    version: '1.0.0',
    enabled: true,
  },
  {
    id: 'browser-automation',
    name: 'Browser Automation',
    description: 'Automate web browsing tasks using Cloudflare Browser Rendering',
    category: 'automation',
    version: '1.0.0',
    enabled: true,
  },
  {
    id: 'task-planner',
    name: 'Task Planner',
    description: 'Break complex tasks into manageable steps and execute autonomously',
    category: 'productivity',
    version: '1.0.0',
    enabled: true,
  },
  {
    id: 'memory-manager',
    name: 'Memory Manager',
    description: 'Store and retrieve information with semantic search across conversations',
    category: 'core',
    version: '1.0.0',
    enabled: true,
  },
  {
    id: 'email-draft',
    name: 'Email Drafter',
    description: 'Compose professional emails based on context and requirements',
    category: 'communication',
    version: '1.0.0',
    enabled: true,
  },
  {
    id: 'data-analyzer',
    name: 'Data Analyzer',
    description: 'Analyze data, generate insights, and create visualizations',
    category: 'analysis',
    version: '1.0.0',
    enabled: true,
  },
  {
    id: 'api-builder',
    name: 'API Builder',
    description: 'Design and generate REST APIs with schemas, handlers, and documentation',
    category: 'development',
    version: '1.0.0',
    enabled: true,
  },
  {
    id: 'document-writer',
    name: 'Document Writer',
    description: 'Generate reports, articles, and documentation with proper formatting',
    category: 'writing',
    version: '1.0.0',
    enabled: true,
  },
  {
    id: 'workflow-engine',
    name: 'Workflow Engine',
    description: 'Create and run multi-step automated workflows with conditional logic',
    category: 'automation',
    version: '1.0.0',
    enabled: true,
  },
  {
    id: 'translator',
    name: 'Translator',
    description: 'Translate text between languages with context-aware accuracy',
    category: 'communication',
    version: '1.0.0',
    enabled: true,
  },
  {
    id: 'summarizer',
    name: 'Summarizer',
    description: 'Summarize long texts, documents, or conversations into concise overviews',
    category: 'productivity',
    version: '1.0.0',
    enabled: true,
  },
];

// List all skills
skillRoutes.get('/', async (c) => {
  // Merge built-in skills with custom skills from KV
  const customSkills = await c.env.OPENCLAW_KV.get('custom_skills', 'json') as Skill[] || [];
  const allSkills = [...BUILT_IN_SKILLS, ...customSkills];
  return c.json(allSkills);
});

// Get a specific skill
skillRoutes.get('/:id', async (c) => {
  const id = c.req.param('id');
  const builtIn = BUILT_IN_SKILLS.find(s => s.id === id);
  if (builtIn) return c.json(builtIn);

  const customSkills = await c.env.OPENCLAW_KV.get('custom_skills', 'json') as Skill[] || [];
  const custom = customSkills.find(s => s.id === id);
  if (custom) return c.json(custom);

  return c.json({ error: 'Skill not found' }, 404);
});

// Create a custom skill
skillRoutes.post('/', async (c) => {
  const { name, description, category, config } = await c.req.json();

  if (!name || !description) {
    return c.json({ error: 'Name and description are required' }, 400);
  }

  const skill: Skill = {
    id: `custom-${crypto.randomUUID().slice(0, 8)}`,
    name,
    description,
    category: category || 'custom',
    version: '1.0.0',
    enabled: true,
    config,
  };

  const customSkills = await c.env.OPENCLAW_KV.get('custom_skills', 'json') as Skill[] || [];
  customSkills.push(skill);
  await c.env.OPENCLAW_KV.put('custom_skills', JSON.stringify(customSkills));

  return c.json(skill, 201);
});

// Toggle skill enable/disable
skillRoutes.patch('/:id/toggle', async (c) => {
  const id = c.req.param('id');

  // Check built-in skills
  const builtInIdx = BUILT_IN_SKILLS.findIndex(s => s.id === id);
  if (builtInIdx >= 0) {
    BUILT_IN_SKILLS[builtInIdx].enabled = !BUILT_IN_SKILLS[builtInIdx].enabled;
    return c.json(BUILT_IN_SKILLS[builtInIdx]);
  }

  // Check custom skills
  const customSkills = await c.env.OPENCLAW_KV.get('custom_skills', 'json') as Skill[] || [];
  const customIdx = customSkills.findIndex(s => s.id === id);
  if (customIdx >= 0) {
    customSkills[customIdx].enabled = !customSkills[customIdx].enabled;
    await c.env.OPENCLAW_KV.put('custom_skills', JSON.stringify(customSkills));
    return c.json(customSkills[customIdx]);
  }

  return c.json({ error: 'Skill not found' }, 404);
});

// Execute a skill
skillRoutes.post('/:id/execute', async (c) => {
  const id = c.req.param('id');
  const { input, context } = await c.req.json();

  const skill = BUILT_IN_SKILLS.find(s => s.id === id);
  if (!skill) {
    const customSkills = await c.env.OPENCLAW_KV.get('custom_skills', 'json') as Skill[] || [];
    const custom = customSkills.find(s => s.id === id);
    if (!custom) return c.json({ error: 'Skill not found' }, 404);
  }

  // Execute skill using the appropriate AI model
  const modelId = id === 'code-generator' || id === 'api-builder' || id === 'workflow-engine'
    ? c.env.DEFAULT_CODING_MODEL
    : c.env.DEFAULT_GENERAL_MODEL;

  const systemPrompt = `You are executing the "${skill?.name || id}" skill. ${skill?.description || ''}. Provide a thorough, high-quality response.`;

  try {
    const response = await c.env.AI.run(modelId, {
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: input },
      ],
      max_tokens: 2048,
    });

    return c.json({
      skillId: id,
      input,
      output: response.response,
      model: modelId,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return c.json({
      error: 'Skill execution failed',
      details: error instanceof Error ? error.message : 'Unknown error',
    }, 500);
  }
});

// Delete a custom skill
skillRoutes.delete('/:id', async (c) => {
  const id = c.req.param('id');

  const customSkills = await c.env.OPENCLAW_KV.get('custom_skills', 'json') as Skill[] || [];
  const filtered = customSkills.filter(s => s.id !== id);

  if (filtered.length === customSkills.length) {
    return c.json({ error: 'Skill not found or is built-in' }, 404);
  }

  await c.env.OPENCLAW_KV.put('custom_skills', JSON.stringify(filtered));
  return c.json({ success: true });
});
