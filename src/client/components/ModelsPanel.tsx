import React, { useState, useEffect } from 'react';
import { useAPI } from '../hooks/useAPI';

interface ModelInfo {
  id: string;
  name: string;
  type: string;
  description: string;
  maxTokens: number;
}

export default function ModelsPanel() {
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [defaults, setDefaults] = useState<any>({});
  const [testPrompt, setTestPrompt] = useState('Hello, what can you do?');
  const [testModel, setTestModel] = useState('');
  const [testResult, setTestResult] = useState<any>(null);
  const { get, post, loading } = useAPI();

  useEffect(() => {
    loadModels();
  }, []);

  const loadModels = async () => {
    try {
      const data = await get('/models');
      setModels(data.models || []);
      setDefaults(data.defaults || {});
      if (data.defaults?.general) setTestModel(data.defaults.general);
    } catch (err) {
      console.error('Failed to load models:', err);
    }
  };

  const testModelRun = async () => {
    if (!testPrompt.trim()) return;

    try {
      const result = await post('/models/test', {
        model: testModel,
        prompt: testPrompt,
      });
      setTestResult(result);
    } catch (err) {
      setTestResult({ error: 'Test failed' });
    }
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'coding': return 'coding';
      case 'general': return 'general';
      case 'embedding': return 'embedding';
      default: return 'general';
    }
  };

  return (
    <div className="panel">
      <div className="panel-header">
        <h2 className="panel-title">AI Models</h2>
        <span style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>
          {models.length} models available
        </span>
      </div>
      <div className="panel-content">
        {/* Model Cards */}
        <div className="model-cards" style={{ marginBottom: '32px' }}>
          {models.map(model => (
            <div
              key={model.id}
              className={`model-card ${
                model.id === defaults.coding || model.id === defaults.general ? 'active' : ''
              }`}
            >
              <h3 className="model-name">{model.name}</h3>
              <span className={`model-type ${getTypeColor(model.type)}`}>
                {model.type}
              </span>
              <p className="model-desc">{model.description}</p>
              <div style={{ marginTop: '12px', fontSize: '12px', color: 'var(--text-muted)' }}>
                Max tokens: {model.maxTokens.toLocaleString()}
              </div>
              <div style={{ marginTop: '8px', fontSize: '11px', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                {model.id}
              </div>
            </div>
          ))}
        </div>

        {/* Model Test */}
        <div style={{
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius)',
          padding: '24px',
        }}>
          <h3 style={{ marginBottom: '16px' }}>Test a Model</h3>
          <div className="form-group">
            <label className="form-label">Model</label>
            <select
              className="form-input"
              value={testModel}
              onChange={e => setTestModel(e.target.value)}
            >
              {models.filter(m => m.type !== 'embedding').map(model => (
                <option key={model.id} value={model.id}>
                  {model.name}
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Prompt</label>
            <input
              className="form-input"
              value={testPrompt}
              onChange={e => setTestPrompt(e.target.value)}
              placeholder="Enter a test prompt..."
            />
          </div>
          <button className="btn-primary" onClick={testModelRun} disabled={loading}>
            {loading ? 'Running...' : 'Run Test'}
          </button>

          {testResult && (
            <div style={{ marginTop: '16px' }}>
              <label className="form-label">Result</label>
              <div style={{ display: 'flex', gap: '16px', marginBottom: '12px', fontSize: '13px', color: 'var(--text-secondary)' }}>
                <span>Model: {testResult.model}</span>
                <span>Latency: {testResult.latencyMs}ms</span>
                {testResult.usage && (
                  <span>Tokens: {testResult.usage.total_tokens}</span>
                )}
              </div>
              <pre style={{
                background: 'var(--bg-primary)',
                padding: '16px',
                borderRadius: 'var(--radius-sm)',
                fontSize: '13px',
                lineHeight: 1.6,
                overflow: 'auto',
                maxHeight: '300px',
                whiteSpace: 'pre-wrap',
              }}>
                {testResult.response || testResult.error || 'No response'}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
