import React, { useState, useEffect } from 'react';
import { useAPI } from '../hooks/useAPI';

interface Task {
  id: string;
  type: string;
  title: string;
  description: string;
  status: string;
  model: string;
  input: string;
  output?: string;
  createdAt: string;
  updatedAt: string;
}

export default function TasksPanel() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [newTask, setNewTask] = useState({
    type: 'general' as 'coding' | 'general' | 'autonomous' | 'workflow',
    title: '',
    description: '',
    input: '',
  });
  const { get, post, del, loading } = useAPI();

  useEffect(() => {
    loadTasks();
  }, []);

  const loadTasks = async () => {
    try {
      const data = await get('/tasks');
      setTasks(data);
    } catch (err) {
      console.error('Failed to load tasks:', err);
    }
  };

  const createTask = async () => {
    if (!newTask.title || !newTask.input) return;

    try {
      await post('/tasks', newTask);
      setShowCreate(false);
      setNewTask({ type: 'general', title: '', description: '', input: '' });
      loadTasks();
    } catch (err) {
      console.error('Failed to create task:', err);
    }
  };

  const executeTask = async (taskId: string) => {
    try {
      await post(`/tasks/${taskId}/execute`, {});
      loadTasks();
    } catch (err) {
      console.error('Failed to execute task:', err);
    }
  };

  const cancelTask = async (taskId: string) => {
    try {
      await post(`/tasks/${taskId}/cancel`, {});
      loadTasks();
    } catch (err) {
      console.error('Failed to cancel task:', err);
    }
  };

  const deleteTask = async (taskId: string) => {
    try {
      await del(`/tasks/${taskId}`);
      loadTasks();
    } catch (err) {
      console.error('Failed to delete task:', err);
    }
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleString();
  };

  return (
    <div className="panel">
      <div className="panel-header">
        <h2 className="panel-title">Tasks</h2>
        <button className="btn-primary" onClick={() => setShowCreate(true)}>
          + New Task
        </button>
      </div>
      <div className="panel-content">
        {showCreate && (
          <div style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius)',
            padding: '20px',
            marginBottom: '20px',
          }}>
            <h3 style={{ marginBottom: '16px' }}>Create New Task</h3>
            <div className="form-group">
              <label className="form-label">Type</label>
              <select
                className="form-input"
                value={newTask.type}
                onChange={e => setNewTask({ ...newTask, type: e.target.value as any })}
              >
                <option value="general">General</option>
                <option value="coding">Coding</option>
                <option value="autonomous">Autonomous</option>
                <option value="workflow">Workflow</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Title</label>
              <input
                className="form-input"
                value={newTask.title}
                onChange={e => setNewTask({ ...newTask, title: e.target.value })}
                placeholder="Task title..."
              />
            </div>
            <div className="form-group">
              <label className="form-label">Description</label>
              <input
                className="form-input"
                value={newTask.description}
                onChange={e => setNewTask({ ...newTask, description: e.target.value })}
                placeholder="Brief description..."
              />
            </div>
            <div className="form-group">
              <label className="form-label">Task Input</label>
              <textarea
                className="form-textarea"
                value={newTask.input}
                onChange={e => setNewTask({ ...newTask, input: e.target.value })}
                placeholder="Describe what you want the AI to do..."
              />
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button className="btn-primary" onClick={createTask} disabled={loading}>
                Create Task
              </button>
              <button className="btn-secondary" onClick={() => setShowCreate(false)}>
                Cancel
              </button>
            </div>
          </div>
        )}

        <div className="task-list">
          {tasks.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-secondary)' }}>
              No tasks yet. Create one to get started.
            </div>
          ) : (
            tasks.map(task => (
              <div key={task.id} className="task-card">
                <div className={`task-status ${task.status}`} />
                <div className="task-info">
                  <div className="task-title">{task.title}</div>
                  <div className="task-meta">
                    {task.type} · {task.status} · {formatDate(task.createdAt)}
                  </div>
                  {task.output && (
                    <pre style={{
                      marginTop: '8px',
                      padding: '8px',
                      background: 'var(--bg-primary)',
                      borderRadius: 'var(--radius-sm)',
                      fontSize: '12px',
                      maxHeight: '100px',
                      overflow: 'auto',
                      whiteSpace: 'pre-wrap',
                    }}>
                      {task.output.substring(0, 300)}
                    </pre>
                  )}
                </div>
                <div className="task-actions">
                  {task.status === 'pending' && (
                    <button className="task-btn execute" onClick={() => executeTask(task.id)}>
                      Execute
                    </button>
                  )}
                  {task.status === 'running' && (
                    <button className="task-btn" onClick={() => cancelTask(task.id)}>
                      Cancel
                    </button>
                  )}
                  <button className="task-btn" onClick={() => deleteTask(task.id)}>
                    Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
