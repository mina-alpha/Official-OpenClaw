/**
 * TaskRunner Durable Object - Manages autonomous task execution
 * with step tracking, retry logic, and persistent state
 */

import type { Env, Task, TaskStep } from '../types';

export class TaskRunner implements DurableObject {
  private state: DurableObjectState;
  private env: Env;

  constructor(state: DurableObjectState, env: Env) {
    this.state = state;
    this.env = env;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    // Create a new task
    if (url.pathname === '/create' && request.method === 'POST') {
      return this.createTask(request);
    }

    // Get task status
    if (url.pathname.startsWith('/status/') && request.method === 'GET') {
      const taskId = url.pathname.split('/').pop()!;
      return this.getTaskStatus(taskId);
    }

    // Execute a task
    if (url.pathname.startsWith('/execute/') && request.method === 'POST') {
      const taskId = url.pathname.split('/').pop()!;
      return this.executeTask(taskId, request);
    }

    // Cancel a task
    if (url.pathname.startsWith('/cancel/') && request.method === 'POST') {
      const taskId = url.pathname.split('/').pop()!;
      return this.cancelTask(taskId);
    }

    // List all tasks
    if (url.pathname === '/list' && request.method === 'GET') {
      return this.listTasks();
    }

    return new Response('Not found', { status: 404 });
  }

  private async createTask(request: Request): Promise<Response> {
    const body = await request.json() as {
      type: Task['type'];
      title: string;
      description: string;
      input: string;
      model?: string;
    };

    const task: Task = {
      id: crypto.randomUUID(),
      type: body.type || 'general',
      title: body.title,
      description: body.description,
      status: 'pending',
      model: body.model || (body.type === 'coding' ? this.env.DEFAULT_CODING_MODEL : this.env.DEFAULT_GENERAL_MODEL),
      input: body.input,
      steps: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Generate execution steps using the AI
    const planStep: TaskStep = {
      id: crypto.randomUUID(),
      name: 'Planning',
      status: 'running',
      timestamp: new Date().toISOString(),
    };
    task.steps.push(planStep);

    await this.env.OPENCLAW_KV.put(`task:${task.id}`, JSON.stringify(task));

    return Response.json(task, { status: 201 });
  }

  private async executeTask(taskId: string, request: Request): Promise<Response> {
    const taskData = await this.env.OPENCLAW_KV.get(`task:${taskId}`, 'json') as Task | null;
    if (!taskData) return new Response('Task not found', { status: 404 });

    taskData.status = 'running';
    taskData.updatedAt = new Date().toISOString();

    try {
      const modelId = taskData.type === 'coding'
        ? this.env.DEFAULT_CODING_MODEL
        : this.env.DEFAULT_GENERAL_MODEL;

      const systemPrompt = taskData.type === 'coding'
        ? 'You are an autonomous coding agent. Execute the task step by step. Write production-ready code.'
        : 'You are an autonomous agent. Complete the task thoroughly and report results.';

      // Execute with AI
      const response = await this.env.AI.run(modelId, {
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: taskData.input },
        ],
        max_tokens: taskData.type === 'coding' ? 4096 : 2048,
        temperature: taskData.type === 'coding' ? 0.2 : 0.5,
      });

      // Update task
      taskData.output = response.response || '';
      taskData.status = 'completed';
      taskData.completedAt = new Date().toISOString();

      // Update steps
      if (taskData.steps.length > 0) {
        taskData.steps[0].status = 'completed';
        taskData.steps[0].output = 'Task execution completed';
      }
      taskData.steps.push({
        id: crypto.randomUUID(),
        name: 'Execution',
        status: 'completed',
        output: response.response?.substring(0, 500),
        timestamp: new Date().toISOString(),
      });

    } catch (error) {
      taskData.status = 'failed';
      taskData.error = error instanceof Error ? error.message : 'Execution failed';

      if (taskData.steps.length > 0) {
        taskData.steps[taskData.steps.length - 1].status = 'failed';
        taskData.steps[taskData.steps.length - 1].output = taskData.error;
      }
    }

    taskData.updatedAt = new Date().toISOString();
    await this.env.OPENCLAW_KV.put(`task:${taskId}`, JSON.stringify(taskData));

    return Response.json(taskData);
  }

  private async getTaskStatus(taskId: string): Promise<Response> {
    const data = await this.env.OPENCLAW_KV.get(`task:${taskId}`, 'json');
    if (!data) return new Response('Task not found', { status: 404 });
    return Response.json(data);
  }

  private async cancelTask(taskId: string): Promise<Response> {
    const taskData = await this.env.OPENCLAW_KV.get(`task:${taskId}`, 'json') as Task | null;
    if (!taskData) return new Response('Task not found', { status: 404 });

    taskData.status = 'cancelled';
    taskData.updatedAt = new Date().toISOString();
    await this.env.OPENCLAW_KV.put(`task:${taskId}`, JSON.stringify(taskData));

    return Response.json(taskData);
  }

  private async listTasks(): Promise<Response> {
    const list = await this.env.OPENCLAW_KV.list({ prefix: 'task:' });
    const tasks = [];

    for (const key of list.keys) {
      const data = await this.env.OPENCLAW_KV.get(key.name, 'json') as Task;
      if (data) tasks.push(data);
    }

    return Response.json(tasks);
  }
}
