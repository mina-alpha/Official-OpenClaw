import React, { useState, useEffect } from 'react';
import { useAPI } from '../hooks/useAPI';

interface SystemInfo {
  name: string;
  version: string;
  runtime: string;
  models: Record<string, { id: string; description: string }>;
  features: string[];
}

interface SystemStats {
  conversations: number;
  tasks: { total: number };
  memories: number;
}

export default function SystemPanel() {
  const [info, setInfo] = useState<SystemInfo | null>(null);
  const [stats, setStats] = useState<SystemStats | null>(null);
  const [config, setConfig] = useState<any>(null);
  const { get } = useAPI();

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [infoData, statsData, configData] = await Promise.all([
        get('/system/info'),
        get('/system/stats'),
        get('/system/config'),
      ]);
      setInfo(infoData);
      setStats(statsData);
      setConfig(configData);
    } catch (err) {
      console.error('Failed to load system data:', err);
    }
  };

  return (
    <div className="panel">
      <div className="panel-header">
        <h2 className="panel-title">System</h2>
      </div>
      <div className="panel-content">
        {/* Stats */}
        {stats && (
          <div className="info-grid" style={{ marginBottom: '32px' }}>
            <div className="info-card">
              <div className="info-label">Conversations</div>
              <div className="info-value">{stats.conversations}</div>
              <div className="info-sub">Total chats created</div>
            </div>
            <div className="info-card">
              <div className="info-label">Tasks</div>
              <div className="info-value">{stats.tasks?.total || 0}</div>
              <div className="info-sub">Autonomous tasks</div>
            </div>
            <div className="info-card">
              <div className="info-label">Memories</div>
              <div className="info-value">{stats.memories}</div>
              <div className="info-sub">Stored entries</div>
            </div>
            <div className="info-card">
              <div className="info-label">Runtime</div>
              <div className="info-value" style={{ fontSize: '16px' }}>CF Workers</div>
              <div className="info-sub">Edge computing</div>
            </div>
          </div>
        )}

        {/* Info */}
        {info && (
          <div style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius)',
            padding: '24px',
            marginBottom: '20px',
          }}>
            <h3 style={{ marginBottom: '16px' }}>{info.name} v{info.version}</h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '14px', marginBottom: '16px' }}>
              Running on {info.runtime}
            </p>

            <h4 style={{ marginBottom: '8px', fontSize: '14px' }}>Built-in AI Models</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
              {Object.entries(info.models).map(([key, model]) => (
                <div key={key} style={{
                  padding: '8px 12px',
                  background: 'var(--bg-tertiary)',
                  borderRadius: 'var(--radius-sm)',
                  fontSize: '13px',
                }}>
                  <strong style={{ textTransform: 'capitalize' }}>{key}:</strong>{' '}
                  <span style={{ color: 'var(--text-secondary)' }}>{model.description}</span>
                  <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', marginTop: '4px' }}>
                    {model.id}
                  </div>
                </div>
              ))}
            </div>

            <h4 style={{ marginBottom: '8px', fontSize: '14px' }}>Features</h4>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {info.features.map((feature, i) => (
                <span key={i} style={{
                  padding: '4px 10px',
                  background: 'var(--accent-subtle)',
                  borderRadius: '12px',
                  fontSize: '12px',
                  color: 'var(--accent)',
                }}>
                  {feature}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Config */}
        {config && (
          <div style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius)',
            padding: '24px',
          }}>
            <h3 style={{ marginBottom: '12px' }}>Configuration</h3>
            <pre style={{
              background: 'var(--bg-primary)',
              padding: '16px',
              borderRadius: 'var(--radius-sm)',
              fontSize: '12px',
              lineHeight: 1.6,
              overflow: 'auto',
              fontFamily: 'var(--font-mono)',
            }}>
              {JSON.stringify(config, null, 2)}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
