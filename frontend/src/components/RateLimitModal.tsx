import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Zap, ShieldCheck, Key, ExternalLink, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface RateLimitModalProps {
  isOpen: boolean;
  onClose: () => void;
  providerName?: string;
}

export const RateLimitModal: React.FC<RateLimitModalProps> = ({ isOpen, onClose }) => {
  const navigate = useNavigate();

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.55)',
          backdropFilter: 'blur(6px)',
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1.5rem',
        }}
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.92, y: 12 }}
          style={{
            maxWidth: '540px',
            width: '100%',
            backgroundColor: 'white',
            borderRadius: '20px',
            padding: '2.25rem',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            border: '1px solid var(--border)',
            position: 'relative',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Close Button */}
          <button
            onClick={onClose}
            style={{
              position: 'absolute',
              top: '1.25rem',
              right: '1.25rem',
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--text-muted)',
              padding: '0.25rem',
            }}
          >
            <X size={20} />
          </button>

          {/* Header Badge */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.25rem' }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: '12px',
                backgroundColor: 'rgba(245, 158, 11, 0.12)',
                color: '#D97706',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Zap size={24} />
            </div>
            <div>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#D97706', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Rate Limit Reached (HTTP 429)
              </span>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
                Bypass Demo Rate Limits with BYOK
              </h2>
            </div>
          </div>

          <p style={{ color: 'var(--text-muted)', fontSize: '0.92rem', lineHeight: 1.6, marginBottom: '1.5rem' }}>
            The shared demo API key has temporarily reached its free request limit. To continue formatting without interruptions, plug in your own free API key in seconds!
          </p>

          {/* Free Key Links Box */}
          <div
            style={{
              padding: '1.25rem',
              borderRadius: '14px',
              backgroundColor: 'var(--bg-panel)',
              border: '1px solid var(--border)',
              marginBottom: '1.5rem',
            }}
          >
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-main)', display: 'block', marginBottom: '0.75rem' }}>
              🔑 GET YOUR FREE API KEY IN SECONDS:
            </span>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              <a
                href="https://console.groq.com/keys"
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '0.6rem 0.85rem',
                  borderRadius: '8px',
                  backgroundColor: 'white',
                  border: '1px solid var(--border)',
                  color: '#F97316',
                  fontWeight: 600,
                  fontSize: '0.85rem',
                  textDecoration: 'none',
                }}
              >
                <span>⚡ Get Free Groq API Key (Fastest)</span>
                <ExternalLink size={14} />
              </a>

              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '0.6rem 0.85rem',
                  borderRadius: '8px',
                  backgroundColor: 'white',
                  border: '1px solid var(--border)',
                  color: '#4285F4',
                  fontWeight: 600,
                  fontSize: '0.85rem',
                  textDecoration: 'none',
                }}
              >
                <span>✨ Get Free Google Gemini Key</span>
                <ExternalLink size={14} />
              </a>
            </div>
          </div>

          {/* Reassurance Badge */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              color: '#059669',
              fontSize: '0.82rem',
              fontWeight: 600,
              marginBottom: '1.5rem',
            }}
          >
            <ShieldCheck size={18} />
            <span>100% Privacy Guaranteed: Your API keys stay local in your browser memory and are never saved on our servers.</span>
          </div>

          {/* Modal Action Buttons */}
          <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-secondary" onClick={onClose} style={{ borderRadius: '10px' }}>
              Close
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                onClose();
                navigate('/settings');
              }}
              style={{ borderRadius: '10px', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
            >
              <Key size={16} /> Enter My API Key
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
