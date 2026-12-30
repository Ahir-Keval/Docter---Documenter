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
    iconColor: '#1E3A8A',
    iconBg: '#DBEAFE',
    available: true,
    desc: 'Format your resume while preserving original layout or applying our compact single-page professional template.',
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
  const resumeMode = useAppStore(state => state.resumeMode);
  const setResumeMode = useAppStore(state => state.setResumeMode);
  const [isQuickFormatting, setIsQuickFormatting] = useState(false);

  if (!sessionId) return <Navigate to="/" replace />;

  const handleNext = () => {
    navigate('/plan');
  };

  const handleQuickFormat = async () => {
    if (!sessionId) return;
    setIsQuickFormatting(true);
    try {
      await apiClient.quickFormat(sessionId, selectedTemplate, resumeMode);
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
                    ? 'var(--ink-warm)'
                    : 'var(--border)',
                  borderWidth: isSelected ? '2px' : tmpl.highlight ? '1.5px' : '1px',
                  transform: isSelected ? 'translateY(-3px)' : 'none',
                  boxShadow: isSelected
                    ? 'var(--shadow-md)'
                    : tmpl.highlight
                    ? 'var(--shadow-sm)'
                    : 'none',
                  transition: 'all 0.2s ease',
                  background: tmpl.highlight && !isSelected
                    ? 'var(--ink-warm-subtle)'
                    : undefined,
                }}
              >
                {/* Selected checkmark */}
                {isSelected && (
                  <div style={{
                    position: 'absolute', top: '-10px', right: '-10px',
                    color: 'var(--accent)',
                    backgroundColor: 'var(--bg-card)',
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

        {/* Resume Mode Selector */}
        {selectedTemplate === 'Resume' && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            style={{
              marginBottom: '2rem',
              padding: '1.25rem',
              backgroundColor: 'var(--bg-panel)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-md)',
            }}
          >
            <div style={{ fontWeight: 600, color: 'var(--text-main)', marginBottom: '0.25rem' }}>
              Choose Resume Formatting Mode
            </div>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
              Your original content will be preserved. Only formatting and layout will be changed.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem' }}>
              <div
                onClick={() => setResumeMode('original_layout')}
                style={{
                  padding: '1rem',
                  borderRadius: 'var(--radius-md)',
                  border: resumeMode === 'original_layout' ? '2px solid var(--accent)' : '1px solid var(--border)',
                  backgroundColor: 'var(--bg-card)',
                  cursor: 'pointer',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                  <strong style={{ color: 'var(--text-main)' }}>Keep Original Layout</strong>
                  <span style={{ fontSize: '0.7rem', padding: '2px 8px', borderRadius: '999px', backgroundColor: '#DCFCE7', color: '#166534', fontWeight: 600 }}>
                    Recommended
                  </span>
                </div>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: 0, lineHeight: 1.45 }}>
                  Fix alignment, spacing, typography and pagination while preserving your resume&apos;s existing design.
                </p>
              </div>

              <div
                onClick={() => setResumeMode('professional')}
                style={{
                  padding: '1rem',
                  borderRadius: 'var(--radius-md)',
                  border: resumeMode === 'professional' ? '2px solid var(--accent)' : '1px solid var(--border)',
                  backgroundColor: 'var(--bg-card)',
                  cursor: 'pointer',
                  display: 'flex',
                  gap: '0.75rem',
                  alignItems: 'flex-start',
                }}
              >
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, color: 'var(--text-main)', marginBottom: '0.4rem' }}>
                    Professional Resume
                  </div>
                  <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: 0, lineHeight: 1.45 }}>
                    Apply our compact, professional single-page resume design using your existing resume content.
                  </p>
                </div>
                {/* Generic Mini Preview of Professional Resume Template */}
                <div
                  aria-label="Professional Resume template preview"
                  style={{
                    width: '64px',
                    minWidth: '64px',
                    height: '84px',
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #CBD5E1',
                    borderRadius: '4px',
                    padding: '6px',
                    fontSize: '4px',
                    color: '#222222',
                    lineHeight: 1.25,
                    boxShadow: '0 1px 2px rgba(0,0,0,0.06)',
                  }}
                >
                  <div style={{ textAlign: 'center', fontWeight: 700, color: '#203E69', fontSize: '5.5px' }}>ALEX MORGAN</div>
                  <div style={{ textAlign: 'center', color: '#4B5563', fontSize: '3.5px', marginBottom: '3px' }}>Software Engineer | City</div>
                  <div style={{ borderBottom: '1px solid #203E69', color: '#203E69', fontWeight: 700, marginBottom: '2px' }}>SUMMARY</div>
                  <div style={{ height: '8px', backgroundColor: '#F1F5F9', marginBottom: '3px' }} />
                  <div style={{ borderBottom: '1px solid #203E69', color: '#203E69', fontWeight: 700, marginBottom: '2px' }}>EXPERIENCE</div>
                  <div style={{ height: '14px', backgroundColor: '#F1F5F9', marginBottom: '3px' }} />
                  <div style={{ borderBottom: '1px solid #203E69', color: '#203E69', fontWeight: 700, marginBottom: '2px' }}>EDUCATION</div>
                  <div style={{ height: '8px', backgroundColor: '#F1F5F9' }} />
                </div>
              </div>
            </div>
          </motion.div>
        )}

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
