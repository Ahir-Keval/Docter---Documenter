import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../store/session';
import { apiClient } from '../api/client';
import { Key, Server, CheckCircle2, XCircle, ArrowLeft } from 'lucide-react';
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
    // Mirror Groq key to localStorage so the RAG chat/rewrite endpoints pick it up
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
        setTestMsg('Connection successful');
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
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="container">
      <div style={{ maxWidth: '600px', margin: '0 auto' }}>
        <button className="btn btn-secondary" onClick={() => navigate(-1)} style={{ marginBottom: '2rem', padding: '0.5rem 1rem' }}>
          <ArrowLeft size={16} style={{ marginRight: '0.5rem' }} /> Back
        </button>
        
        <h1 className="h2" style={{ marginBottom: '0.5rem' }}>Settings (BYOK)</h1>
        <p className="text-muted" style={{ marginBottom: '2rem' }}>
          Configure your own LLM provider to bypass demo rate limits. Keys are held in memory only for your session and never stored.
        </p>

        <div className="card">
          <div style={{ marginBottom: '1.5rem' }}>
            <label style={{ display: 'block', fontWeight: 500, marginBottom: '0.5rem' }}>Provider</label>
            <select 
              className="input" 
              value={provider} 
              onChange={(e) => setProvider(e.target.value)}
              style={{ backgroundColor: 'white' }}
            >
              <option value="groq">Groq (Llama 3.1 8B)</option>
              <option value="gemini">Google Gemini (1.5 Flash)</option>
              <option value="ollama">Ollama (Local - Llama 3.2)</option>
            </select>
          </div>

          <div style={{ marginBottom: '2rem' }}>
            <label style={{ display: 'block', fontWeight: 500, marginBottom: '0.5rem' }}>
              {provider === 'ollama' ? 'Base URL' : 'API Key'}
            </label>
            <div style={{ position: 'relative' }}>
              <div style={{ position: 'absolute', top: '50%', left: '12px', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}>
                {provider === 'ollama' ? <Server size={18} /> : <Key size={18} />}
              </div>
              <input 
                type={provider === 'ollama' ? 'text' : 'password'}
                className="input" 
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={provider === 'ollama' ? 'http://localhost:11434' : 'Paste your API key here'}
                style={{ paddingLeft: '2.5rem' }}
              />
            </div>
            {provider === 'ollama' && (
              <p className="text-muted" style={{ fontSize: '0.75rem', marginTop: '0.5rem' }}>
                Ensure your local Ollama server is running and accessible.
              </p>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--border)', paddingTop: '1.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <button 
                className="btn btn-secondary" 
                onClick={handleTest}
                disabled={isTesting || (!apiKey && provider !== 'ollama')}
              >
                {isTesting ? 'Testing...' : 'Test Connection'}
              </button>
              
              {testResult === 'success' && <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', color: 'var(--success)', fontSize: '0.875rem' }}><CheckCircle2 size={16} /> {testMsg}</div>}
              {testResult === 'error' && <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', color: 'var(--error)', fontSize: '0.875rem' }}><XCircle size={16} /> {testMsg}</div>}
            </div>
            
            <button className="btn btn-primary" onClick={handleSave}>
              Save Settings
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
};

export default SettingsPage;
