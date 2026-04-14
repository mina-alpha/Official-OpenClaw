import React, { useState } from 'react';
import Sidebar from './components/Sidebar';
import ChatPanel from './components/ChatPanel';
import SkillsPanel from './components/SkillsPanel';
import TasksPanel from './components/TasksPanel';
import MemoryPanel from './components/MemoryPanel';
import ModelsPanel from './components/ModelsPanel';
import SystemPanel from './components/SystemPanel';
import { WebSocketProvider } from './hooks/useWebSocket';

type Panel = 'chat' | 'skills' | 'tasks' | 'memory' | 'models' | 'system';

export default function App() {
  const [activePanel, setActivePanel] = useState<Panel>('chat');
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const renderPanel = () => {
    switch (activePanel) {
      case 'chat': return <ChatPanel />;
      case 'skills': return <SkillsPanel />;
      case 'tasks': return <TasksPanel />;
      case 'memory': return <MemoryPanel />;
      case 'models': return <ModelsPanel />;
      case 'system': return <SystemPanel />;
    }
  };

  return (
    <WebSocketProvider>
      <div className="app-container">
        <Sidebar
          activePanel={activePanel}
          onPanelChange={setActivePanel}
          isOpen={sidebarOpen}
          onToggle={() => setSidebarOpen(!sidebarOpen)}
        />
        <main className={`main-content ${sidebarOpen ? '' : 'sidebar-collapsed'}`}>
          {renderPanel()}
        </main>
      </div>
    </WebSocketProvider>
  );
}
