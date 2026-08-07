import React, { useRef, useEffect } from 'react';
import { Sparkles, AlertTriangle, CheckCircle2, MousePointer } from 'lucide-react';

export const BeforeAfterSlider: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const rafId = useRef<number | null>(null);

  const updatePos = (clientX: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = clientX - rect.left;
    let percentage = (x / rect.width) * 100;
    if (percentage < 3) percentage = 3;
    if (percentage > 97) percentage = 97;

    if (rafId.current) cancelAnimationFrame(rafId.current);
    rafId.current = requestAnimationFrame(() => {
      if (containerRef.current) {
        containerRef.current.style.setProperty('--pos', `${percentage}%`);
      }
    });
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    updatePos(e.clientX);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length > 0) {
      updatePos(e.touches[0].clientX);
    }
  };

  useEffect(() => {
    // Set initial 50% slider position
    if (containerRef.current) {
      containerRef.current.style.setProperty('--pos', '50%');
    }
    return () => {
      if (rafId.current) cancelAnimationFrame(rafId.current);
    };
  }, []);

  return (
    <div style={{ margin: '2.5rem 0', textAlign: 'center' }}>
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem', fontSize: '0.85rem', fontWeight: 600, color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        <MousePointer size={16} /> Hover mouse over image to see live transformation
      </div>

      <div
        ref={containerRef}
        onMouseMove={handleMouseMove}
        onTouchMove={handleTouchMove}
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: '820px',
          height: '380px',
          margin: '0 auto',
          borderRadius: 'var(--radius-lg)',
          overflow: 'hidden',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.15), 0 0 0 1px var(--border)',
          cursor: 'crosshair',
          userSelect: 'none',
          backgroundColor: '#FAFAFA',
          willChange: 'contents',
        }}
      >
        {/* AFTER / FORMATTED VIEW (Right Base Layer) */}
        <div
          style={{
            position: 'absolute',
            top: 0, left: 0, right: 0, bottom: 0,
            padding: '2.25rem 2.5rem',
            textAlign: 'left',
            backgroundColor: 'white',
            fontFamily: 'Calibri, sans-serif',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, padding: '0.2rem 0.6rem', borderRadius: '4px', backgroundColor: '#D1FAE5', color: '#047857', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
              <CheckCircle2 size={13} /> Docter Formatted Result
            </span>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Calibri • 11pt Body • 1.15 Line Spacing</span>
          </div>

          <h2 style={{ fontSize: '1.4rem', fontWeight: 700, color: '#1E3A8A', margin: '0 0 0.5rem 0', letterSpacing: '-0.01em' }}>
            EXECUTIVE PROJECT REPORT
          </h2>
          <h3 style={{ fontSize: '1.05rem', fontWeight: 600, color: '#1E3A8A', margin: '0 0 0.75rem 0' }}>
            1. System Architecture Overview
          </h3>
          <p style={{ fontSize: '0.9rem', color: '#334155', lineHeight: 1.5, margin: '0 0 0.85rem 0' }}>
            The enterprise application maintains strict structural cleanup, standardizing headings, tables, and paragraphs into publication-ready layouts.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.88rem', color: '#334155', paddingLeft: '1rem', borderLeft: '3px solid #1E3A8A' }}>
            <div>• Automated 60/40 asymmetric heading hierarchy</div>
            <div>• Normalized font sizes & widow/orphan protection</div>
            <div>• Real-time streaming RAG AI Q&A integration</div>
          </div>
        </div>

        {/* BEFORE / UNFORMATTED VIEW (Left Overlay Layer with GPU Clip Path) */}
        <div
          style={{
            position: 'absolute',
            top: 0, left: 0, bottom: 0,
            width: '100%',
            clipPath: 'polygon(0 0, var(--pos, 50%) 0, var(--pos, 50%) 100%, 0 100%)',
            padding: '2.25rem 2.5rem',
            textAlign: 'left',
            backgroundColor: '#F8FAFC',
            fontFamily: '"Times New Roman", Times, serif',
            willChange: 'clip-path',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, padding: '0.2rem 0.6rem', borderRadius: '4px', backgroundColor: '#FEE2E2', color: '#DC2626', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
              <AlertTriangle size={13} /> Original Messy Draft
            </span>
            <span style={{ fontSize: '0.75rem', color: '#94A3B8' }}>Irregular Fonts • Bad Spacing • Misaligned</span>
          </div>

          <h2 style={{ fontSize: '1.1rem', fontWeight: 400, color: '#000', margin: '1rem 0 0.2rem 0', textTransform: 'lowercase' }}>
            executive project report
          </h2>
          <h3 style={{ fontSize: '0.9rem', fontWeight: 400, color: '#475569', margin: '0 0 1.2rem 0' }}>
            1. system architecture overview
          </h3>
          <p style={{ fontSize: '0.85rem', color: '#64748B', lineHeight: 2.1, margin: '0 0 1rem 0' }}>
            The  enterprise   application maintains  strict structural cleanup standardizing headings tables  and  paragraphs into publication  ready layouts.
          </p>

          <div style={{ fontSize: '0.82rem', color: '#64748B', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <div>*  Automated 60/40 asymmetric heading hierarchy</div>
            <div>*  Normalized font sizes & widow/orphan protection</div>
            <div>*  Real-time streaming RAG AI Q&A integration</div>
          </div>
        </div>

        {/* SLIDER DIVIDER LINE & HOVER HANDLE */}
        <div
          style={{
            position: 'absolute',
            top: 0, bottom: 0,
            left: 'var(--pos, 50%)',
            width: '2px',
            backgroundColor: 'white',
            boxShadow: '0 0 12px rgba(0,0,0,0.35)',
            transform: 'translateX(-50%)',
            pointerEvents: 'none',
            zIndex: 10,
            willChange: 'left',
          }}
        >
          <div
            style={{
              position: 'absolute',
              top: '50%', left: '50%',
              transform: 'translate(-50%, -50%)',
              width: '42px', height: '42px',
              borderRadius: '50%',
              backgroundColor: 'white',
              boxShadow: '0 4px 16px rgba(59, 130, 246, 0.35)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: 'var(--accent)',
              border: '2px solid var(--accent)',
            }}
          >
            <Sparkles size={20} />
          </div>
        </div>
      </div>
    </div>
  );
};
