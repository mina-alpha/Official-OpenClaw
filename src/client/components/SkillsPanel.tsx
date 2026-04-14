import React, { useState, useEffect } from 'react';
import { useAPI } from '../hooks/useAPI';

interface Skill {
  id: string;
  name: string;
  description: string;
  category: string;
  version: string;
  enabled: boolean;
}

export default function SkillsPanel() {
  const [skills, setSkills] = useState<Skill[]>([]);
  const [selectedSkill, setSelectedSkill] = useState<Skill | null>(null);
  const [skillInput, setSkillInput] = useState('');
  const [skillOutput, setSkillOutput] = useState('');
  const { get, post, loading } = useAPI();

  useEffect(() => {
    loadSkills();
  }, []);

  const loadSkills = async () => {
    try {
      const data = await get('/skills');
      setSkills(data);
    } catch (err) {
      console.error('Failed to load skills:', err);
    }
  };

  const executeSkill = async (skill: Skill) => {
    if (!skillInput.trim()) return;
    setSelectedSkill(skill);
    setSkillOutput('');

    try {
      const result = await post(`/skills/${skill.id}/execute`, {
        input: skillInput,
      });
      setSkillOutput(result.output || 'No output');
    } catch (err) {
      setSkillOutput('Error executing skill');
    }
  };

  const categories = [...new Set(skills.map(s => s.category))];

  return (
    <div className="panel">
      <div className="panel-header">
        <h2 className="panel-title">Skills</h2>
        <span style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>
          {skills.length} skills available
        </span>
      </div>
      <div className="panel-content">
        {selectedSkill ? (
          <div>
            <button
              className="btn-secondary"
              onClick={() => { setSelectedSkill(null); setSkillOutput(''); }}
              style={{ marginBottom: '16px' }}
            >
              ← Back to Skills
            </button>
            <h3 style={{ marginBottom: '8px' }}>{selectedSkill.name}</h3>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '16px', fontSize: '14px' }}>
              {selectedSkill.description}
            </p>
            <div className="form-group">
              <label className="form-label">Input</label>
              <textarea
                className="form-textarea"
                value={skillInput}
                onChange={e => setSkillInput(e.target.value)}
                placeholder={`Enter input for ${selectedSkill.name}...`}
              />
            </div>
            <button
              className="btn-primary"
              onClick={() => executeSkill(selectedSkill)}
              disabled={loading || !skillInput.trim()}
            >
              {loading ? 'Executing...' : 'Execute Skill'}
            </button>
            {skillOutput && (
              <div style={{ marginTop: '16px' }}>
                <label className="form-label">Output</label>
                <pre style={{
                  background: 'var(--bg-primary)',
                  padding: '16px',
                  borderRadius: 'var(--radius-sm)',
                  fontSize: '13px',
                  lineHeight: 1.6,
                  overflow: 'auto',
                  maxHeight: '400px',
                  whiteSpace: 'pre-wrap',
                }}>
                  {skillOutput}
                </pre>
              </div>
            )}
          </div>
        ) : (
          <>
            {categories.map(cat => (
              <div key={cat} style={{ marginBottom: '24px' }}>
                <h3 style={{
                  fontSize: '13px',
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                  color: 'var(--text-muted)',
                  marginBottom: '12px',
                }}>
                  {cat}
                </h3>
                <div className="skill-grid">
                  {skills.filter(s => s.category === cat).map(skill => (
                    <div
                      key={skill.id}
                      className="skill-card"
                      onClick={() => setSelectedSkill(skill)}
                    >
                      <div className="skill-card-header">
                        <span className="skill-name">{skill.name}</span>
                        <span className="skill-badge">{skill.category}</span>
                      </div>
                      <p className="skill-description">{skill.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
