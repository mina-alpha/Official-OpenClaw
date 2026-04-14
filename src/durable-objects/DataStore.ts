/**
 * DataStore Durable Object - SQLite-backed persistent storage
 * for conversations, tasks, and memory
 *
 * Cloudflare DO SQLite: sql.exec(query, ...bindings) - bindings as spread args
 */

export class DataStore implements DurableObject {
  private state: DurableObjectState;
  private db: SqlStorage;

  constructor(state: DurableObjectState, env: any) {
    this.state = state;
    this.db = state.storage.sql;
    this.initTables();
  }

  private initTables() {
    this.db.exec(`CREATE TABLE IF NOT EXISTS conversations (id TEXT PRIMARY KEY, title TEXT NOT NULL, model TEXT DEFAULT 'general', created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`);
    this.db.exec(`CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL, role TEXT NOT NULL, content TEXT NOT NULL, model TEXT, timestamp TEXT NOT NULL, metadata TEXT)`);
    this.db.exec(`CREATE TABLE IF NOT EXISTS tasks (id TEXT PRIMARY KEY, type TEXT DEFAULT 'general', title TEXT NOT NULL, description TEXT DEFAULT '', status TEXT DEFAULT 'pending', model TEXT, input TEXT NOT NULL, output TEXT, error TEXT, steps TEXT DEFAULT '[]', created_at TEXT NOT NULL, updated_at TEXT NOT NULL, completed_at TEXT)`);
    this.db.exec(`CREATE TABLE IF NOT EXISTS memory (id TEXT PRIMARY KEY, key TEXT NOT NULL, value TEXT NOT NULL, category TEXT DEFAULT 'general', created_at TEXT NOT NULL, updated_at TEXT NOT NULL, access_count INTEGER DEFAULT 0)`);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    try {
      // CONVERSATIONS - LIST
      if (path === '/conversations' && method === 'GET') {
        const results = this.db.exec('SELECT id, title, model, created_at, updated_at FROM conversations ORDER BY updated_at DESC').toArray();
        const conversations = [];
        for (const row of results) {
          const msgCount = this.db.exec('SELECT COUNT(*) as cnt FROM messages WHERE conversation_id = ?', (row as any).id).toArray();
          conversations.push({
            id: (row as any).id,
            title: (row as any).title,
            model: (row as any).model,
            createdAt: (row as any).created_at,
            updatedAt: (row as any).updated_at,
            messageCount: (msgCount[0] as any)?.cnt || 0,
          });
        }
        return Response.json(conversations);
      }

      // CONVERSATIONS - CREATE
      if (path === '/conversations' && method === 'POST') {
        const body: any = await request.json();
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        this.db.exec(
          `INSERT INTO conversations (id, title, model, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`,
          id, body.title || 'New Chat', body.model || 'general', now, now
        );
        return Response.json({
          id, title: body.title || 'New Chat', messages: [],
          model: body.model || 'general', createdAt: now, updatedAt: now,
        }, { status: 201 });
      }

      // CONVERSATIONS - ADD MESSAGES
      if (path.startsWith('/conversations/') && path.endsWith('/messages') && method === 'POST') {
        const parts = path.split('/');
        const convId = parts[2];
        const body: any = await request.json();
        const messages: any[] = body.messages || [];
        for (const msg of messages) {
          const msgId = msg.id || crypto.randomUUID();
          const existing = this.db.exec('SELECT id FROM messages WHERE id = ?', msgId).toArray();
          if (existing.length === 0) {
            this.db.exec(
              `INSERT INTO messages (id, conversation_id, role, content, model, timestamp, metadata) VALUES (?, ?, ?, ?, ?, ?, ?)`,
              msgId, convId, msg.role, msg.content, msg.model || null, msg.timestamp || new Date().toISOString(), msg.metadata ? JSON.stringify(msg.metadata) : null
            );
          }
        }
        this.db.exec('UPDATE conversations SET updated_at = ? WHERE id = ?', new Date().toISOString(), convId);
        return Response.json({ success: true });
      }

      // CONVERSATIONS - GET
      const convMatch = path.match(/^\/conversations\/([^/]+)$/);
      if (convMatch && method === 'GET') {
        const convId = convMatch[1];
        const conv = this.db.exec('SELECT * FROM conversations WHERE id = ?', convId).toArray();
        if (conv.length === 0) return Response.json({ error: 'Not found' }, { status: 404 });
        const messages = this.db.exec('SELECT * FROM messages WHERE conversation_id = ? ORDER BY timestamp ASC', convId).toArray();
        return Response.json({
          ...(conv[0] as any),
          messages: messages.map((m: any) => ({
            id: m.id, role: m.role, content: m.content, model: m.model,
            timestamp: m.timestamp, metadata: m.metadata ? JSON.parse(m.metadata) : null,
          })),
        });
      }

      // CONVERSATIONS - DELETE
      if (convMatch && method === 'DELETE') {
        const convId = convMatch[1];
        this.db.exec('DELETE FROM messages WHERE conversation_id = ?', convId);
        this.db.exec('DELETE FROM conversations WHERE id = ?', convId);
        return Response.json({ success: true });
      }

      // TASKS - LIST
      if (path === '/tasks' && method === 'GET') {
        const results = this.db.exec('SELECT * FROM tasks ORDER BY created_at DESC').toArray();
        return Response.json(results.map((row: any) => ({
          ...row, steps: JSON.parse(row.steps || '[]'),
        })));
      }

      // TASKS - CREATE
      if (path === '/tasks' && method === 'POST') {
        const body: any = await request.json();
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        const model = body.type === 'coding' ? body.codingModel : body.generalModel;
        const steps = JSON.stringify([{ id: crypto.randomUUID(), name: 'Planning', status: 'pending', timestamp: now }]);
        this.db.exec(
          `INSERT INTO tasks (id, type, title, description, status, model, input, steps, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          id, body.type || 'general', body.title, body.description || '', 'pending', model, body.input, steps, now, now
        );
        return Response.json({
          id, type: body.type || 'general', title: body.title, description: body.description || '',
          status: 'pending', model, input: body.input, output: null,
          steps: JSON.parse(steps), createdAt: now, updatedAt: now,
        }, { status: 201 });
      }

      // TASKS - GET
      const taskMatch = path.match(/^\/tasks\/([^/]+)$/);
      if (taskMatch && method === 'GET') {
        const taskId = taskMatch[1];
        const result = this.db.exec('SELECT * FROM tasks WHERE id = ?', taskId).toArray();
        if (result.length === 0) return Response.json({ error: 'Task not found' }, { status: 404 });
        const row: any = result[0];
        return Response.json({ ...row, steps: JSON.parse(row.steps || '[]') });
      }

      // TASKS - UPDATE STATUS
      const taskStatusMatch = path.match(/^\/tasks\/([^/]+)\/status$/);
      if (taskStatusMatch && method === 'POST') {
        const taskId = taskStatusMatch[1];
        const body: any = await request.json();
        const now = new Date().toISOString();
        this.db.exec('UPDATE tasks SET status = ?, updated_at = ? WHERE id = ?', body.status, now, taskId);
        return Response.json({ success: true });
      }

      // TASKS - SAVE RESULT
      const taskResultMatch = path.match(/^\/tasks\/([^/]+)\/result$/);
      if (taskResultMatch && method === 'POST') {
        const taskId = taskResultMatch[1];
        const body: any = await request.json();
        const now = new Date().toISOString();
        this.db.exec(
          'UPDATE tasks SET status = ?, output = ?, error = ?, updated_at = ?, completed_at = ? WHERE id = ?',
          body.status, body.output || null, body.error || null, now, body.status === 'completed' ? now : null, taskId
        );
        const result = this.db.exec('SELECT * FROM tasks WHERE id = ?', taskId).toArray();
        if (result.length === 0) return Response.json({ error: 'Task not found' }, { status: 404 });
        const row: any = result[0];
        return Response.json({ ...row, steps: JSON.parse(row.steps || '[]') });
      }

      // TASKS - CANCEL
      const taskCancelMatch = path.match(/^\/tasks\/([^/]+)\/cancel$/);
      if (taskCancelMatch && method === 'POST') {
        const taskId = taskCancelMatch[1];
        const now = new Date().toISOString();
        this.db.exec('UPDATE tasks SET status = ?, updated_at = ? WHERE id = ?', 'cancelled', now, taskId);
        return Response.json({ success: true });
      }

      // TASKS - DELETE
      if (taskMatch && method === 'DELETE') {
        const taskId = taskMatch[1];
        this.db.exec('DELETE FROM tasks WHERE id = ?', taskId);
        return Response.json({ success: true });
      }

      // MEMORY - LIST
      if (path === '/memory' && method === 'GET') {
        const category = url.searchParams.get('category');
        let results;
        if (category) {
          results = this.db.exec('SELECT * FROM memory WHERE category = ? ORDER BY updated_at DESC', category).toArray();
        } else {
          results = this.db.exec('SELECT * FROM memory ORDER BY updated_at DESC').toArray();
        }
        return Response.json(results.map((row: any) => ({
          id: row.id, key: row.key, value: row.value, category: row.category,
          createdAt: row.created_at, updatedAt: row.updated_at, accessCount: row.access_count,
        })));
      }

      // MEMORY - CREATE
      if (path === '/memory' && method === 'POST') {
        const body: any = await request.json();
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        this.db.exec(
          `INSERT INTO memory (id, key, value, category, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
          id, body.key, body.value, body.category || 'general', now, now
        );
        return Response.json({
          id, key: body.key, value: body.value,
          category: body.category || 'general',
          createdAt: now, updatedAt: now, accessCount: 0,
        }, { status: 201 });
      }

      // MEMORY - SEARCH
      if (path === '/memory/search' && method === 'POST') {
        const body: any = await request.json();
        const query = body.query?.toLowerCase() || '';
        const limit = body.limit || 10;
        const likeQuery = `%${query}%`;
        const results = this.db.exec(
          `SELECT * FROM memory WHERE LOWER(key) LIKE ? OR LOWER(value) LIKE ? OR LOWER(category) LIKE ? ORDER BY updated_at DESC LIMIT ?`,
          likeQuery, likeQuery, likeQuery, limit
        ).toArray();
        return Response.json(results.map((row: any) => ({
          id: row.id, key: row.key, value: row.value, category: row.category,
          createdAt: row.created_at, updatedAt: row.updated_at, accessCount: row.access_count,
        })));
      }

      // MEMORY - DELETE
      const memMatch = path.match(/^\/memory\/([^/]+)$/);
      if (memMatch && method === 'DELETE') {
        const memId = memMatch[1];
        this.db.exec('DELETE FROM memory WHERE id = ?', memId);
        return Response.json({ success: true });
      }

      // STATS
      if (path === '/stats' && method === 'GET') {
        const convResult = this.db.exec('SELECT COUNT(*) as cnt FROM conversations').toArray();
        const taskResult = this.db.exec('SELECT COUNT(*) as cnt FROM tasks').toArray();
        const memResult = this.db.exec('SELECT COUNT(*) as cnt FROM memory').toArray();
        return Response.json({
          conversations: (convResult[0] as any)?.cnt || 0,
          tasks: { total: (taskResult[0] as any)?.cnt || 0 },
          memories: (memResult[0] as any)?.cnt || 0,
          timestamp: new Date().toISOString(),
        });
      }

      return Response.json({ error: 'Not found' }, { status: 404 });

    } catch (error) {
      console.error('DataStore error:', error);
      return Response.json({
        error: 'DataStore error',
        details: error instanceof Error ? error.message : 'Unknown error',
      }, { status: 500 });
    }
  }
}
