import React, { useState } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { useAppStore } from '../store/session';
import { apiClient } from '../api/client';
import { CheckCircle2, Code, FileText, Sparkles, Briefcase, GraduationCap, BookOpen, Zap, RefreshCw } from 'lucide-react';
import { motion } from 'framer-motion';

const templates = [
  {
    id: 'Native',
    title: 'Native (Keep My Style)',
    icon: Sparkles,
    iconColor: 'var(--text-main)',
    iconBg: 'var(--bg-panel)',
    badge: 'Recommended',
    
    available: true,
    desc: 'Detects your document\'s own fonts, sizes, and spacing — then enforces them consistently throughout. No external style imposed.',
    highlight: true,
  },
  {
    id: 'Business Report',
    title: 'Business Report',
    icon: Briefcase,
    iconColor: 'var(--text-main)',
    iconBg: 'var(--bg-panel)',
    available: true,
    desc: 'Professional Calibri-based styling with deep navy accents for corporate environments.',
    highlight: false,
  },
  {
    id: 'APA 7th Edition',
    title: 'APA 7th Edition',
    icon: GraduationCap,
    iconColor: 'var(--text-main)',
    iconBg: 'var(--bg-panel)',
    badge: 'APA 7',
    
    available: true,
    desc: 'Strict 1-inch margins, Times New Roman 12pt, double spacing, and APA standard heading levels.',
    highlight: false,
  },
  {
    id: 'IEEE Style',
    title: 'IEEE Style',
    icon: Zap,
    iconColor: 'var(--text-main)',
    iconBg: 'var(--bg-panel)',
    badge: 'IEEE',
    
    available: true,
    desc: 'Engineering publication format with compact spacing, table styling, and Roman numbered headings.',
    highlight: false,
  },
  {
    id: 'MLA 9th Edition',
    title: 'MLA 9th Edition',
    icon: BookOpen,
    iconColor: 'var(--text-main)',
    iconBg: 'var(--bg-panel)',
    badge: 'MLA 9',
    
    available: true,
    desc: 'Humanities standard with 1-inch margins, 12pt Times New Roman, and half-inch paragraph indents.',
    highlight: false,
  },
  {
    id: 'Academic Paper',
    title: 'Academic Paper (General)',
    icon: GraduationCap,
    iconColor: 'var(--text-main)',
    iconBg: 'var(--bg-panel)',
    available: true,
    desc: 'Classic Times New Roman layout adhering to general university submission guidelines.',
    highlight: false,
  },
  {
    id: 'Resume',
    title: 'Resume',
    icon: FileText,
    iconColor: 'var(--text-muted)',
    iconBg: 'var(--bg-panel)',
    available: false,
    desc: 'Modern, two-column ATS-friendly resume layout.',
    highlight: false,
  },
  {
    id: 'Technical Documentation',
    title: 'Technical Documentation',
    icon: Code,
    iconColor: 'var(--text-muted)',
    iconBg: 'var(--bg-panel)',
    available: false,
    desc: 'Monospace code block support with clear technical hierarchy.',
    highlight: false,
  },
];

const TemplatePage: React.FC = () => {
  const navigate = useNavigate();
  const sessionId = useAppStore(state => state.sessionId);
  const selectedTemplate = useAppStore(state => state.selectedTemplate);
  const setTemplate = useAppStore(state => state.setTemplate);
  const [isQuickFormatting, setIsQuickFormatting] = useState(false);

  if (!sessionId) return <Navigate to="/" replace />;

  const handleNext = () => {
    navigate('/plan');
  };

  const handleQuickFormat = async () => {
    if (!sessionId) return;
    setIsQuickFormatting(true);
    try {
      await apiClient.quickFormat(sessionId, selectedTemplate);
      navigate('/preview');
    } catch (err: any) {
      alert('Quick format failed: ' + err.message);
    } finally {
      setIsQuickFormatting(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="container">
      <div style={{ maxWidth: '960px', margin: '0 auto' }}>
        <h1 className="h1" style={{ marginBottom: '0.5rem' }}>Select a Template</h1>
        <p className="text-muted" style={{ marginBottom: '2rem', fontSize: '1.125rem' }}>
          Choose how you want your document to look after formatting.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.5rem', marginBottom: '3rem' }}>
          {templates.map((tmpl, idx) => {
            const Icon = tmpl.icon;
            const isSelected = selectedTemplate === tmpl.id;

            return (
              <motion.div
                key={tmpl.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.06 }}
                onClick={() => tmpl.available && setTemplate(tmpl.id)}
                className="card"
                title={!tmpl.available ? "This template is currently under development and will be available in a future update." : undefined}
                style={{
                  position: 'relative',
                  cursor: tmpl.available ? 'pointer' : 'not-allowed',
                  opacity: tmpl.available ? 1 : 0.55,
                  borderColor: isSelected
                    ? 'var(--accent)'
                    : tmpl.highlight
                    ? 'rgba(124, 58, 237, 0.3)'
                    : 'var(--border)',
                  borderWidth: isSelected ? '2px' : tmpl.highlight ? '1.5px' : '1px',
                  transform: isSelected ? 'translateY(-3px)' : 'none',
                  boxShadow: isSelected
                    ? `0 8px 24px var(--accent-subtle)`
                    : tmpl.highlight
                    ? '0 2px 12px rgba(124,58,237,0.08)'
                    : 'none',
                  transition: 'all 0.2s ease',
                  background: tmpl.highlight && !isSelected
                    ? 'linear-gradient(135deg, rgba(124,58,237,0.03), transparent)'
                    : undefined,
                }}
              >
                {/* Selected checkmark */}
                {isSelected && (
                  <div style={{
                    position: 'absolute', top: '-10px', right: '-10px',
                    color: 'var(--accent)',
                    backgroundColor: 'white',
                    borderRadius: '50%',
                  }}>
                    <CheckCircle2 size={24} fill="white" />
                  </div>
                )}

                {/* Coming Soon badge */}
                {!tmpl.available && (
                  <div style={{
                    position: 'absolute', top: '10px', right: '10px',
                    fontSize: '0.7rem', fontWeight: 600,
                    backgroundColor: 'var(--bg-panel)',
                    padding: '0.2rem 0.5rem',
                    borderRadius: '4px', zIndex: 2,
                    color: 'var(--text-muted)',
                  }}>
                    Coming Soon
                  </div>
                )}

                {/* Recommended badge */}
                {tmpl.badge && tmpl.available && (
                  <div style={{
                    position: 'absolute', top: '-1px', right: '16px',
                    fontSize: '0.7rem', fontWeight: 700,
                    backgroundColor: 'var(--bg-panel)',
                    color: 'var(--text-muted)',
                    border: '1px solid var(--border)',
                    padding: '0.2rem 0.6rem',
                    borderRadius: '0 0 6px 6px',
                  }}>
                    {tmpl.badge}
                  </div>
                )}

                {/* Icon block */}
                <div style={{
                  height: '120px',
                  backgroundColor: tmpl.iconBg,
                  borderRadius: 'var(--radius-md)',
                  marginBottom: '1rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: '1px solid',
                  borderColor: isSelected ? 'var(--accent-subtle)' : 'transparent',
                }}>
                  <Icon size={48} color={tmpl.iconColor} strokeWidth={1.5} />
                </div>

                <h3 className="h3" style={{ marginBottom: '0.5rem', color: isSelected ? 'var(--accent)' : undefined }}>
                  {tmpl.title}
                </h3>
                <p className="text-muted" style={{ fontSize: '0.875rem', lineHeight: 1.5 }}>
                  {tmpl.desc}
                </p>
              </motion.div>
            );
          })}
        </div>

        {/* Info box for Native mode */}
        {selectedTemplate === 'Native' && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            style={{
              marginBottom: '2rem',
              padding: '1rem 1.25rem',
              backgroundColor: 'var(--bg-panel)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-md)',
              display: 'flex',
              gap: '0.75rem',
              alignItems: 'flex-start',
            }}
          >
            <Sparkles size={20} color="var(--text-main)" style={{ marginTop: '2px', flexShrink: 0 }} />
            <div>
              <div style={{ fontWeight: 600, color: 'var(--text-main)', marginBottom: '0.25rem' }}>Native Style Mode Active</div>
              <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>
                The formatter will detect your document's dominant font, size, line spacing, and paragraph spacing —
                then enforce those rules consistently across every paragraph. No fonts or sizes will be changed.
                Enable <strong>Pixel-perfect cleanup</strong> on the next screen to also remove blank lines and double spaces.
              </p>
            </div>
          </motion.div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', flexWrap: 'wrap' }}>
          <button className="btn btn-secondary" onClick={() => navigate(-1)}>Back</button>
          <button
            className="btn btn-secondary"
            onClick={handleQuickFormat}
            disabled={isQuickFormatting}
            title="Format instantly using rule-based analysis — no AI/LLM, ~2-5 seconds"
            style={{ gap: '0.5rem', color: 'var(--text-main)', borderColor: 'var(--border)' }}
          >
            {isQuickFormatting ? <RefreshCw size={16} className="spin" /> : <Zap size={16} />}
            {isQuickFormatting ? 'Formatting...' : 'Quick Format (No AI)'}
          </button>
          <button className="btn btn-primary" onClick={handleNext}>Next: Review & Approve</button>
        </div>
      </div>
    </motion.div>
  );
};

export default TemplatePage;
