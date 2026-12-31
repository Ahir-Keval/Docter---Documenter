import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Send, X, Bot, User, Sparkles, RefreshCw, HelpCircle, Trash2 } from 'lucide-react';
import { apiClient } from '../api/client';

import { useAppStore } from '../store/session';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface ChatDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  sessionId: string;
  filename?: string | null;
}

export const ChatDrawer: React.FC<ChatDrawerProps> = ({ isOpen, onClose, sessionId, filename }) => {
  const { apiKey } = useAppStore();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputQuestion, setInputQuestion] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen && sessionId) {
      // Trigger background indexing if not already indexed
      apiClient.indexDocument(sessionId).catch(() => {});
      // Load saved persistent chat history
      apiClient.getChatHistory(sessionId).then(history => {
        if (history && history.length > 0) {
          setMessages(history);
        }
      }).catch(() => {});
    }
  }, [isOpen, sessionId]);

  const handleClearHistory = async () => {
    if (!sessionId) return;
    try {
      await apiClient.clearChatHistory(sessionId);
      setMessages([]);
    } catch (e) {}
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming]);

  const handleSend = async (questionText?: string) => {
    const query = (questionText || inputQuestion).trim();
    if (!query || isStreaming || !sessionId) return;

    setInputQuestion('');
    const newMessages: ChatMessage[] = [...messages, { role: 'user', content: query }];
    setMessages(newMessages);
    setIsStreaming(true);

    // Append initial empty assistant message to stream into
    setMessages(prev => [...prev, { role: 'assistant', content: '' }]);

    try {
      const historyForPrompt = newMessages.slice(-10);
      await apiClient.askQuestion(
        sessionId,
        query,
        historyForPrompt,
        apiKey,
        (chunk) => {
          setMessages(prev => {
            const updated = [...prev];
            const lastIndex = updated.length - 1;
            if (lastIndex >= 0 && updated[lastIndex].role === 'assistant') {
              updated[lastIndex] = {
                ...updated[lastIndex],
                content: updated[lastIndex].content + chunk,
              };
            }
            return updated;
          });
        }
      );
    } catch (err: any) {
      setMessages(prev => {
        const updated = [...prev];
        const lastIndex = updated.length - 1;
        if (lastIndex >= 0 && updated[lastIndex].role === 'assistant') {
          updated[lastIndex] = {
            ...updated[lastIndex],
            content: `⚠️ Error: ${err.message || 'Could not fetch answer from Docter AI.'}`,
          };
        }
        return updated;
      });
    } finally {
      setIsStreaming(false);
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  };

  const suggestions = [
    "Summarize this document in 3 key bullet points",
    "What are the main objectives mentioned?",
    "Extract all numbers, dates, and figures",
    "List key recommendations or conclusions",
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.4 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            style={{
              position: 'fixed',
              top: 0, left: 0, right: 0, bottom: 0,
              backgroundColor: 'black',
              zIndex: 998,
            }}
          />

          {/* Slide-Over Drawer Panel */}
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 220 }}
            style={{
              position: 'fixed',
              top: 0, right: 0, bottom: 0,
              width: '100%',
              maxWidth: '460px',
              backgroundColor: 'white',
              boxShadow: '-4px 0 24px rgba(0,0,0,0.15)',
              zIndex: 999,
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            {/* Header */}
            <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'var(--bg-panel)' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--primary)' }}>
                  <Bot size={22} color="var(--accent)" /> Ask Docter AI
                </h3>
                {filename && (
                  <p className="text-muted" style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '340px' }}>
                    Document: {filename}
                  </p>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                {messages.length > 0 && (
                  <button onClick={handleClearHistory} title="Clear Chat History" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: '0.25rem' }}>
                    <Trash2 size={18} />
                  </button>
                )}
                <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: '0.25rem' }}>
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Chat Body */}
            <div style={{ flex: 1, padding: '1.25rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {messages.length === 0 ? (
                <div style={{ padding: '2rem 1rem', textAlign: 'center' }}>
                  <div style={{ width: '48px', height: '48px', borderRadius: '50%', backgroundColor: 'rgba(59,130,246,0.1)', color: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem' }}>
                    <Sparkles size={24} />
                  </div>
                  <h4 style={{ margin: '0 0 0.5rem 0' }}>Chat with your Document</h4>
                  <p className="text-muted" style={{ fontSize: '0.88rem', marginBottom: '1.5rem' }}>
                    Ask questions, get summaries, or extract key findings. Docter AI searches vector embeddings via Groq API.
                  </p>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', textAlign: 'left' }}>
                    <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Suggested Prompts</span>
                    {suggestions.map((prompt, idx) => (
                      <button
                        key={idx}
                        onClick={() => handleSend(prompt)}
                        style={{
                          padding: '0.6rem 0.85rem', borderRadius: 'var(--radius-md)',
                          border: '1px solid var(--border)', backgroundColor: 'var(--bg-main)',
                          cursor: 'pointer', fontSize: '0.85rem', textAlign: 'left',
                          color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: '0.4rem',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <HelpCircle size={14} color="var(--accent)" /> {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg, index) => (
                  <div
                    key={index}
                    style={{
                      display: 'flex',
                      gap: '0.75rem',
                      alignItems: 'flex-start',
                      flexDirection: msg.role === 'user' ? 'row-reverse' : 'row',
                    }}
                  >
                    <div
                      style={{
                        width: '32px', height: '32px', borderRadius: '50%',
                        backgroundColor: msg.role === 'user' ? 'var(--accent)' : 'rgba(59,130,246,0.15)',
                        color: msg.role === 'user' ? 'white' : 'var(--accent)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                      }}
                    >
                      {msg.role === 'user' ? <User size={16} /> : <Bot size={16} />}
                    </div>

                    <div
                      style={{
                        maxWidth: '82%',
                        padding: '0.75rem 1rem',
                        borderRadius: 'var(--radius-md)',
                        backgroundColor: msg.role === 'user' ? 'var(--accent)' : 'var(--bg-panel)',
                        color: msg.role === 'user' ? 'white' : 'var(--primary)',
                        border: msg.role === 'user' ? 'none' : '1px solid var(--border)',
                        fontSize: '0.9rem',
                        lineHeight: 1.5,
                        whiteSpace: 'pre-wrap',
                      }}
                    >
                      {msg.content
                        ? msg.content.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
                            part.startsWith('**') && part.endsWith('**') ? (
                              <strong key={i}>{part.slice(2, -2)}</strong>
                            ) : (
                              <React.Fragment key={i}>{part}</React.Fragment>
                            )
                          )
                        : isStreaming && index === messages.length - 1 ? (
                        <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--text-muted)' }}>
                          <RefreshCw size={14} className="spin" /> Thinking...
                        </span>
                      ) : '')}
                    </div>
                  </div>
                ))
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Input Bar */}
            <div style={{ padding: '1rem 1.25rem', borderTop: '1px solid var(--border)', backgroundColor: 'white' }}>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSend();
                }}
                style={{ display: 'flex', gap: '0.5rem' }}
              >
                <input
                  ref={inputRef}
                  type="text"
                  placeholder="Ask any question about this document..."
                  value={inputQuestion}
                  onChange={(e) => setInputQuestion(e.target.value)}
                  disabled={isStreaming}
                  style={{
                    flex: 1, padding: '0.65rem 0.9rem', borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border)', fontSize: '0.9rem', outline: 'none',
                    backgroundColor: 'var(--bg-main)',
                  }}
                />
                <button
                  type="submit"
                  disabled={!inputQuestion.trim() || isStreaming}
                  className="btn btn-primary"
                  style={{ padding: '0.65rem 1rem', gap: '0.3rem' }}
                >
                  <Send size={16} />
                </button>
              </form>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};
