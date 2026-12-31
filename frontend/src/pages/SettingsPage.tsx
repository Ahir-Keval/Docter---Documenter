import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../store/session';
import { apiClient } from '../api/client';
import { Server, CheckCircle2, XCircle, ArrowLeft, ShieldCheck, ExternalLink, Lock } from 'lucide-react';
import { motion } from 'framer-motion';

const SettingsPage: React.FC = () => {
  const navigate = useNavigate();
  const { provider: storedProvider, apiKey: storedApiKey, setSettings } = useAppStore();
  
  const [provider, setProvider] = useState(storedProvider);
  const [apiKey, setApiKey] = useState(storedApiKey);
  
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<'idle' | 'success' | 'error'>('idle');
  const [testMsg, setTestMsg] = useState('');

  const handleSave = () => {
    setSettings(provider, apiKey);
    if (provider === 'groq' && apiKey) {
      localStorage.setItem('groq_api_key', apiKey);
    } else {
      localStorage.removeItem('groq_api_key');
    }
    navigate(-1);
  };

  const handleTest = async () => {
    setIsTesting(true);
    setTestResult('idle');
    try {
      const res = await apiClient.testConnection(provider, apiKey);
      if (res.status === 'success') {
        setTestResult('success');
        setTestMsg('Connection successful!');
      } else {
        setTestResult('error');
        setTestMsg(res.message || 'Connection failed');
      }
    } catch (err: any) {
      setTestResult('error');
      setTestMsg(err.message || 'Connection failed');
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="container" style={{ paddingBottom: '4rem' }}>
      <div style={{ maxWidth: '640px', margin: '1.5rem auto' }}>
        <button
          className="btn btn-secondary"
          onClick={() => navigate(-1)}
          style={{ marginBottom: '1.5rem', padding: '0.45rem 0.9rem', fontSize: '0.85rem' }}
        >
          <ArrowLeft size={16} style={{ marginRight: '0.4rem' }} /> Back
        </button>
        
        <h1 className="h2" style={{ marginBottom: '0.4rem', fontSize: '1.75rem', fontWeight: 800 }}>
          API Key Settings (BYOK)
        </h1>
        <p className="text-muted" style={{ marginBottom: '2rem', fontSize: '0.92rem', lineHeight: 1.6 }}>
          Bring Your Own Key to bypass shared rate limits and enjoy unlimited document processing speeds.
        </p>

        {/* 100% Privacy Reassurance Banner */}
        <div
          style={{
            padding: '1.25rem',
            borderRadius: '12px',
            backgroundColor: 'var(--success-subtle)',
            border: '1px solid var(--border-strong)',
            marginBottom: '2rem',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '0.85rem',
          }}
        >
          <ShieldCheck size={22} color="var(--success)" style={{ marginTop: '0.1rem', flexShrink: 0 }} />
          <div>
            <h4 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 700, color: 'var(--success)' }}>
              100% Risk-Free & Private
            </h4>
            <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: 'var(--text-body)', lineHeight: 1.5 }}>
              Your API keys are saved <strong>locally in your browser memory only</strong>. We never store, log, or transmit your private API keys to any database or backend server.
            </p>
          </div>
        </div>

        {/* Main Settings Card */}
        <div className="card" style={{ padding: '2rem', borderRadius: '12px', backgroundColor: 'var(--bg-card)', border: '1px solid var(--border)' }}>
          <div style={{ marginBottom: '1.5rem' }}>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.4rem', fontSize: '0.875rem' }}>
              LLM Provider
            </label>
            <select 
              className="input" 
              value={provider} 
              onChange={(e) => setProvider(e.target.value)}
              style={{ backgroundColor: 'white', padding: '0.65rem 0.9rem', borderRadius: '10px' }}
            >
              <option value="groq">Groq Llama 3.3 70B (Ultra Fast - Free)</option>
              <option value="gemini">Google Gemini 3.5 Flash Lite (Free)</option>
              <option value="ollama">Ollama (Local Machine - Llama 3.2)</option>
            </select>
          </div>

          <div style={{ marginBottom: '1.75rem' }}>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.4rem', fontSize: '0.875rem' }}>
              {provider === 'ollama' ? 'Base URL' : 'Private API Key'}
            </label>
            <div style={{ position: 'relative' }}>
              <div style={{ position: 'absolute', top: '50%', left: '0.9rem', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}>
                {provider === 'ollama' ? <Server size={18} /> : <Lock size={18} />}
              </div>
              <input 
                type={provider === 'ollama' ? 'text' : 'password'}
                className="input" 
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={provider === 'ollama' ? 'http://localhost:11434' : 'Paste your API key here (e.g. gsk_...)'}
                style={{ paddingLeft: '2.5rem', paddingRight: '1rem', paddingTop: '0.65rem', paddingBottom: '0.65rem', borderRadius: '10px' }}
              />
            </div>
          </div>

          {/* Quick API Key Creation Links */}
          <div
            style={{
              padding: '1rem 1.1rem',
              borderRadius: '12px',
              backgroundColor: 'var(--bg-panel)',
              border: '1px solid var(--border)',
              marginBottom: '2rem',
            }}
          >
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-main)', display: 'block', marginBottom: '0.5rem' }}>
              ⚡ NEED A FREE API KEY? GET ONE IN SECONDS:
            </span>
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
              <a
                href="https://console.groq.com/keys"
                target="_blank"
                rel="noopener noreferrer"
                style={{ fontSize: '0.82rem', fontWeight: 600, color: '#F97316', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
              >
                Groq Console (Llama 3.3) <ExternalLink size={13} />
              </a>
              <span style={{ color: 'var(--border)' }}>•</span>
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noopener noreferrer"
                style={{ fontSize: '0.82rem', fontWeight: 600, color: '#4285F4', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
              >
                Google AI Studio (Gemini 3.5) <ExternalLink size={13} />
              </a>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--border)', paddingTop: '1.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <button 
                type="button"
                className="btn btn-secondary" 
                onClick={handleTest}
                disabled={isTesting || (!apiKey && provider !== 'ollama')}
                style={{ borderRadius: '10px' }}
              >
                {isTesting ? 'Testing...' : 'Test Connection'}
              </button>
              
              {testResult === 'success' && <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', color: '#059669', fontSize: '0.875rem', fontWeight: 600 }}><CheckCircle2 size={16} /> {testMsg}</div>}
              {testResult === 'error' && <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', color: 'var(--error)', fontSize: '0.875rem', fontWeight: 500 }}><XCircle size={16} /> {testMsg}</div>}
            </div>
            
            <button type="button" className="btn btn-primary" onClick={handleSave} style={{ borderRadius: '10px' }}>
              Save Settings
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
};

export default SettingsPage;
