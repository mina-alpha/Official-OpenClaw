/**
 * Cron Scheduler - Handles scheduled tasks and maintenance
 */

import type { Env } from '../types';

export async function handleScheduled(env: Env, controller: ScheduledController) {
  const now = new Date();
  console.log(`[CRON] Scheduled trigger at ${now.toISOString()}`);

  // Check for pending tasks that need execution
  const taskList = await env.OPENCLAW_KV.list({ prefix: 'task:' });

  for (const key of taskList.keys) {
    const task = await env.OPENCLAW_KV.get(key.name, 'json') as any;
    if (!task) continue;

    // Auto-retry failed tasks (up to 3 retries)
    if (task.status === 'failed' && (task.retries || 0) < 3) {
      console.log(`[CRON] Retrying failed task: ${task.id}`);
      task.status = 'pending';
      task.retries = (task.retries || 0) + 1;
      await env.OPENCLAW_KV.put(key.name, JSON.stringify(task));
    }

    // Clean up old completed tasks (older than 7 days)
    if (task.status === 'completed' && task.completedAt) {
      const completedDate = new Date(task.completedAt);
      const daysSinceCompletion = (now.getTime() - completedDate.getTime()) / (1000 * 60 * 60 * 24);
      if (daysSinceCompletion > 7) {
        await env.OPENCLAW_KV.delete(key.name);
        console.log(`[CRON] Cleaned up old task: ${task.id}`);
      }
    }
  }

  // Clean up stale memory entries (not accessed in 30 days)
  const memoryList = await env.OPENCLAW_KV.list({ prefix: 'memory:' });
  for (const key of memoryList.keys) {
    const entry = await env.OPENCLAW_KV.get(key.name, 'json') as any;
    if (!entry) continue;

    const lastAccess = new Date(entry.updatedAt || entry.createdAt);
    const daysSinceAccess = (now.getTime() - lastAccess.getTime()) / (1000 * 60 * 60 * 24);
    if (daysSinceAccess > 30 && entry.accessCount === 0) {
      await env.OPENCLAW_KV.delete(key.name);
      console.log(`[CRON] Cleaned up stale memory: ${entry.id}`);
    }
  }

  console.log(`[CRON] Scheduled tasks completed`);
}
