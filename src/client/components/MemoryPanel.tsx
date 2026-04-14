import React, { useState, useEffect } from 'react';
import { useAPI } from '../hooks/useAPI';

interface MemoryEntry {
  id: string;
  key: string;
  value: string;
  category: string;
  createdAt: string;
  accessCount: number;
}

export default function MemoryPanel() {
  const [memories, setMemories] = useState<MemoryEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [newMemory, setNewMemory] = useState({ key: '', value: '', category: 'general' });
  const { get, post, del, loading } = useAPI();

  useEffect(() => {
    loadMemories();
  }, []);

  const loadMemories = async () => {
    try {
      const data = await get('/memory');
      setMemories(data);
    } catch (err) {
      console.error('Failed to load memories:', err);
    }
  };

  const addMemory = async () => {
    if (!newMemory.key || !newMemory.value) return;

    try {
      await post('/memory', newMemory);
      setShowAdd(false);
      setNewMemory({ key: '', value: '', category: 'general' });
      loadMemories();
    } catch (err) {
      console.error('Failed to add memory:', err);
    }
  };

  const searchMemories = async () => {
    if (!searchQuery.trim()) {
      loadMemories();
      return;
    }

    try {
      const data = await post('/memory/search', {
        query: searchQuery,
        semantic: true,
        limit: 20,
      });
      setMemories(data);
    } catch (err) {
      console.error('Failed to search memories:', err);
    }
  };

  const deleteMemory = async (id: string) => {
    try {
      await del(`/memory/${id}`);
      loadMemories();
    } catch (err) {
      console.error('Failed to delete memory:', err);
    }
  };

  return (
    <div className="panel">
      <div className="panel-header">
        <h2 className="panel-title">Memory</h2>
        <button className="btn-primary" onClick={() => setShowAdd(true)}>
          + Add Memory
        </button>
      </div>
      <div className="panel-content">
        {/* Search */}
        <div style={{ display: 'flex', gap: '8px', marginBottom: '20px' }}>
          <input
            className="form-input"
            style={{ flex: 1 }}
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && searchMemories()}
            placeholder="Search memories (semantic search supported)..."
          />
          <button className="btn-primary" onClick={searchMemories}>Search</button>
        </div>

        {/* Add Memory Form */}
        {showAdd && (
          <div style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius)',
            padding: '20px',
            marginBottom: '20px',
          }}>
            <h3 style={{ marginBottom: '16px' }}>Add New Memory</h3>
            <div className="form-group">
              <label className="form-label">Key</label>
              <input
                className="form-input"
                value={newMemory.key}
                onChange={e => setNewMemory({ ...newMemory, key: e.target.value })}
                placeholder="e.g., user_preference, api_config..."
              />
            </div>
            <div className="form-group">
              <label className="form-label">Value</label>
              <textarea
                className="form-textarea"
                value={newMemory.value}
                onChange={e => setNewMemory({ ...newMemory, value: e.target.value })}
                placeholder="The information to remember..."
              />
            </div>
            <div className="form-group">
              <label className="form-label">Category</label>
              <select
                className="form-input"
                value={newMemory.category}
                onChange={e => setNewMemory({ ...newMemory, category: e.target.value })}
              >
                <option value="general">General</option>
                <option value="preference">Preference</option>
                <option value="context">Context</option>
                <option value="fact">Fact</option>
                <option value="instruction">Instruction</option>
              </select>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button className="btn-primary" onClick={addMemory} disabled={loading}>Save</button>
              <button className="btn-secondary" onClick={() => setShowAdd(false)}>Cancel</button>
            </div>
          </div>
        )}

        {/* Memory List */}
        <div className="memory-list">
          {memories.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-secondary)' }}>
              No memories stored yet. Add one to get started.
            </div>
          ) : (
            memories.map(memory => (
              <div key={memory.id} className="memory-item">
                <span className="memory-key">{memory.key}</span>
                <span className="memory-value">{memory.value}</span>
                <span className="memory-category">{memory.category}</span>
                <button
                  className="task-btn"
                  onClick={() => deleteMemory(memory.id)}
                  style={{ marginLeft: '8px' }}
                >
                  Delete
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
