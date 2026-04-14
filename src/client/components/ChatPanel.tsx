import React, { useState, useRef, useEffect } from 'react';
import { useAPI } from '../hooks/useAPI';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  model?: string;
  timestamp: string;
}

export default function ChatPanel() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [model, setModel] = useState<'auto' | 'coding' | 'general'>('auto');
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const { post, loading } = useAPI();

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping]);

  const sendMessage = async () => {
    if (!input.trim() || loading) return;

    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: 'user',
      content: input.trim(),
      timestamp: new Date().toISOString(),
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsTyping(true);

    try {
      const response = await post('/chat', {
        messages: [...messages, userMessage].map(m => ({
          role: m.role,
          content: m.content,
        })),
        model,
      });

      const assistantMessage: Message = {
        id: response.id || crypto.randomUUID(),
        role: 'assistant',
        content: response.content,
        model: response.model,
        timestamp: response.timestamp || new Date().toISOString(),
      };

      setMessages(prev => [...prev, assistantMessage]);
    } catch (error) {
      setMessages(prev => [...prev, {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: 'Sorry, I encountered an error. Please try again.',
        timestamp: new Date().toISOString(),
      }]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const quickActions = [
    { title: 'Write Code', desc: 'Generate production-ready code', prompt: 'Write a complete REST API with authentication in TypeScript' },
    { title: 'Debug Issue', desc: 'Find and fix bugs in your code', prompt: 'How do I debug a Node.js memory leak? Show me the steps and code.' },
    { title: 'Create Workflow', desc: 'Build an automated workflow', prompt: 'Create a CI/CD pipeline workflow for deploying a Next.js app to Cloudflare Workers' },
    { title: 'Analyze Data', desc: 'Get insights from your data', prompt: 'Analyze the following dataset and provide key insights and recommendations' },
  ];

  const formatContent = (content: string) => {
    // Simple markdown-like formatting
    let formatted = content
      .replace(/```(\w+)?\n([\s\S]*?)```/g, '<pre><code>$2</code></pre>')
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\n/g, '<br/>');
    return formatted;
  };

  return (
    <div className="chat-panel">
      <div className="chat-header">
        <h2 className="chat-header-title">OpenClaw Chat</h2>
        <div className="model-selector">
          {(['auto', 'coding', 'general'] as const).map(m => (
            <button
              key={m}
              className={`model-btn ${model === m ? 'active' : ''}`}
              onClick={() => setModel(m)}
            >
              {m === 'auto' ? '⚡ Auto' : m === 'coding' ? '💻 Coding' : '🤖 General'}
            </button>
          ))}
        </div>
      </div>

      {messages.length === 0 ? (
        <div className="welcome-screen">
          <div className="welcome-icon">OC</div>
          <h1 className="welcome-title">Welcome to OpenClaw</h1>
          <p className="welcome-subtitle">
            Your AI-powered agentic assistant with built-in coding and general-purpose models.
            Choose a model or let Auto select the best one for your task.
          </p>
          <div className="quick-actions">
            {quickActions.map((action, i) => (
              <div
                key={i}
                className="quick-action"
                onClick={() => {
                  setInput(action.prompt);
                }}
              >
                <div className="quick-action-title">{action.title}</div>
                <div className="quick-action-desc">{action.desc}</div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="chat-messages">
          {messages.map(msg => (
            <div key={msg.id} className={`message ${msg.role}`}>
              <div className="message-avatar">
                {msg.role === 'user' ? '👤' : 'OC'}
              </div>
              <div
                className="message-bubble"
                dangerouslySetInnerHTML={{ __html: formatContent(msg.content) }}
              />
            </div>
          ))}
          {isTyping && (
            <div className="message assistant">
              <div className="message-avatar">OC</div>
              <div className="typing-indicator">
                <div className="typing-dot" />
                <div className="typing-dot" />
                <div className="typing-dot" />
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>
      )}

      <div className="chat-input-area">
        <div className="chat-input-wrapper">
          <textarea
            className="chat-input"
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type a message... (Enter to send, Shift+Enter for new line)"
            rows={1}
          />
          <button
            className="send-btn"
            onClick={sendMessage}
            disabled={!input.trim() || loading}
          >
            ➤
          </button>
        </div>
      </div>
    </div>
  );
}
