import React from 'react';

interface SidebarProps {
  activePanel: string;
  onPanelChange: (panel: any) => void;
  isOpen: boolean;
  onToggle: () => void;
}

const navItems = [
  { id: 'chat', label: 'Chat', icon: '💬' },
  { id: 'skills', label: 'Skills', icon: '⚡' },
  { id: 'tasks', label: 'Tasks', icon: '📋' },
  { id: 'memory', label: 'Memory', icon: '🧠' },
  { id: 'models', label: 'AI Models', icon: '🤖' },
  { id: 'system', label: 'System', icon: '⚙️' },
];

export default function Sidebar({ activePanel, onPanelChange, isOpen, onToggle }: SidebarProps) {
  return (
    <aside className={`sidebar ${isOpen ? '' : 'collapsed'}`}>
      <div className="sidebar-header">
        <div className="sidebar-logo">OC</div>
        {isOpen && <span className="sidebar-title">OpenClaw</span>}
      </div>

      <nav className="sidebar-nav">
        {navItems.map(item => (
          <div
            key={item.id}
            className={`nav-item ${activePanel === item.id ? 'active' : ''}`}
            onClick={() => onPanelChange(item.id)}
          >
            <span className="nav-icon">{item.icon}</span>
            {isOpen && <span className="nav-label">{item.label}</span>}
          </div>
        ))}
      </nav>

      <div className="sidebar-footer">
        <button className="toggle-btn" onClick={onToggle}>
          {isOpen ? '◀' : '▶'}
        </button>
      </div>
    </aside>
  );
}
