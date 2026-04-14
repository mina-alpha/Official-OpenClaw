/**
 * Tasks API Routes - Autonomous task management and execution
 */

import { Hono } from 'hono';
import type { Env, Task } from '../types';

export const taskRoutes = new Hono<{ Bindings: Env }>();

// Create a new task
taskRoutes.post('/', async (c) => {
  const { type, title, description, input, model } = await c.req.json();

  if (!title || !input) {
    return c.json({ error: 'Title and input are required' }, 400);
  }

  const task: Task = {
    id: crypto.randomUUID(),
    type: type || 'general',
    title,
    description: description || '',
    status: 'pending',
    model: model || (type === 'coding' ? c.env.DEFAULT_CODING_MODEL : c.env.DEFAULT_GENERAL_MODEL),
    input,
    steps: [{
      id: crypto.randomUUID(),
      name: 'Planning',
      status: 'pending',
      timestamp: new Date().toISOString(),
    }],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  await c.env.OPENCLAW_KV.put(`task:${task.id}`, JSON.stringify(task));

  return c.json(task, 201);
});

// List all tasks
taskRoutes.get('/', async (c) => {
  const list = await c.env.OPENCLAW_KV.list({ prefix: 'task:' });
  const tasks: Task[] = [];

  for (const key of list.keys) {
    const data = await c.env.OPENCLAW_KV.get(key.name, 'json') as Task;
    if (data) tasks.push(data);
  }

  // Sort by creation date (newest first)
  tasks.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return c.json(tasks);
});

// Get a specific task
taskRoutes.get('/:id', async (c) => {
  const id = c.req.param('id');
  const data = await c.env.OPENCLAW_KV.get(`task:${id}`, 'json');

  if (!data) return c.json({ error: 'Task not found' }, 404);
  return c.json(data);
});

// Execute a task with AI
taskRoutes.post('/:id/execute', async (c) => {
  const id = c.req.param('id');
  const taskData = await c.env.OPENCLAW_KV.get(`task:${id}`, 'json') as Task | null;

  if (!taskData) return c.json({ error: 'Task not found' }, 404);
  if (taskData.status === 'running') return c.json({ error: 'Task is already running' }, 409);

  taskData.status = 'running';
  taskData.updatedAt = new Date().toISOString();

  // Mark first step as running
  if (taskData.steps && taskData.steps.length > 0) {
    taskData.steps[0].status = 'running';
  }

  await c.env.OPENCLAW_KV.put(`task:${id}`, JSON.stringify(taskData));

  // Execute the task
  const modelId = taskData.type === 'coding'
    ? c.env.DEFAULT_CODING_MODEL
    : c.env.DEFAULT_GENERAL_MODEL;

  const systemPrompt = taskData.type === 'autonomous'
    ? 'You are an autonomous agent. Plan and execute the task step by step. Be thorough and complete.'
    : taskData.type === 'coding'
    ? 'You are a coding agent. Write production-ready code. Include tests and documentation.'
    : 'You are a task execution agent. Complete the task thoroughly and report results.';

  try {
    const response = await c.env.AI.run(modelId, {
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: taskData.input },
      ],
      max_tokens: taskData.type === 'coding' ? 4096 : 2048,
      temperature: taskData.type === 'coding' ? 0.2 : 0.5,
    });

    taskData.output = response.response || '';
    taskData.status = 'completed';
    taskData.completedAt = new Date().toISOString();

    if (taskData.steps && taskData.steps.length > 0) {
      taskData.steps[0].status = 'completed';
      taskData.steps[0].output = 'Task completed successfully';
    }

    taskData.steps?.push({
      id: crypto.randomUUID(),
      name: 'Completed',
      status: 'completed',
      output: response.response?.substring(0, 200),
      timestamp: new Date().toISOString(),
    });

  } catch (error) {
    taskData.status = 'failed';
    taskData.error = error instanceof Error ? error.message : 'Execution failed';

    if (taskData.steps && taskData.steps.length > 0) {
      taskData.steps[taskData.steps.length - 1].status = 'failed';
      taskData.steps[taskData.steps.length - 1].output = taskData.error;
    }
  }

  taskData.updatedAt = new Date().toISOString();
  await c.env.OPENCLAW_KV.put(`task:${id}`, JSON.stringify(taskData));

  return c.json(taskData);
});

// Cancel a running task
taskRoutes.post('/:id/cancel', async (c) => {
  const id = c.req.param('id');
  const taskData = await c.env.OPENCLAW_KV.get(`task:${id}`, 'json') as Task | null;

  if (!taskData) return c.json({ error: 'Task not found' }, 404);

  taskData.status = 'cancelled';
  taskData.updatedAt = new Date().toISOString();
  await c.env.OPENCLAW_KV.put(`task:${id}`, JSON.stringify(taskData));

  return c.json(taskData);
});

// Delete a task
taskRoutes.delete('/:id', async (c) => {
  const id = c.req.param('id');
  await c.env.OPENCLAW_KV.delete(`task:${id}`);
  return c.json({ success: true });
});
