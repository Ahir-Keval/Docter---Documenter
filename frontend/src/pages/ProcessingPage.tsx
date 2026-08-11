import React, { useEffect, useState, useRef } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { useAppStore } from '../store/session';
import { apiClient } from '../api/client';
import { motion } from 'framer-motion';
import { CheckCircle2, CircleDashed, FileSearch, Paintbrush, AlignLeft, LayoutPanelLeft, Clock } from 'lucide-react';

const STAGES = [
  { id: 'parsing', label: 'Parsing Document', icon: FileSearch },
  { id: 'classifying', label: 'Classifying Structure', icon: AlignLeft },
  { id: 'formatting', label: 'Applying Template', icon: Paintbrush },
  { id: 'rendering', label: 'Rendering Preview', icon: LayoutPanelLeft },
];

const ProcessingPage: React.FC = () => {
  const navigate = useNavigate();
  const { sessionId, plan, selectedTemplate, strictMode } = useAppStore();
  const [currentStage, setCurrentStage] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  
  const startTimeRef = useRef(Date.now());
  const timerRef = useRef<any>(null);

  useEffect(() => {
    if (!sessionId || !plan) return;

    let isMounted = true;
    startTimeRef.current = Date.now();

    // Live millisecond timer
    timerRef.current = setInterval(() => {
      setElapsedMs(Date.now() - startTimeRef.current);
    }, 50);

    const runFormatting = async () => {
      try {
        // Stage 1 & 2 progress simulation while API initializes
        const stageInterval = setInterval(() => {
          setCurrentStage(prev => (prev < 2 ? prev + 1 : prev));
        }, 800);

        // 1. Run core document formatting pipeline
        await apiClient.approvePlan(sessionId, plan, selectedTemplate, strictMode);
        clearInterval(stageInterval);

        if (!isMounted) return;

        // 2. Stage 3: Rendering Preview & Pre-warming Cache
        setCurrentStage(3); // Rendering Preview stage

        // Pre-fetch Page 1 previews so /preview page displays instantly on redirect with ZERO loading text
        await Promise.all([
          apiClient.getPreview(sessionId, 1, 'formatted').catch(() => null),
          apiClient.getPreview(sessionId, 1, 'original').catch(() => null),
        ]);

        if (isMounted) {
          if (timerRef.current) clearInterval(timerRef.current);
          setCurrentStage(STAGES.length); // All 4 stages complete

          // Brief delay so user sees 100% checkmarks + final elapsed time
          setTimeout(() => {
            navigate('/preview');
          }, 600);
        }
      } catch (err: any) {
        if (isMounted) {
          if (timerRef.current) clearInterval(timerRef.current);
          setError(err.message || 'Formatting failed');
        }
      }
    };

    runFormatting();

    return () => {
      isMounted = false;
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [sessionId, plan, selectedTemplate, strictMode, navigate]);

  if (!sessionId || !plan) return <Navigate to="/" replace />;

  if (error) {
    return (
      <div className="container" style={{ textAlign: 'center', marginTop: '4rem' }}>
        <h2 className="h2" style={{ color: 'var(--error)' }}>Processing Failed</h2>
        <p className="text-muted">{error}</p>
        <button className="btn btn-primary" onClick={() => navigate(-1)} style={{ marginTop: '2rem' }}>Go Back</button>
      </div>
    );
  }

  const progressPercent = Math.min((currentStage / STAGES.length) * 100, 100);
  const elapsedFormatted = (elapsedMs / 1000).toFixed(1);

  return (
    <div className="container flex-center" style={{ minHeight: '60vh' }}>
      <div style={{ maxWidth: '600px', width: '100%', textAlign: 'center' }}>
        <h1 className="h1" style={{ textAlign: 'center', marginBottom: '0.5rem' }}>Formatting your Document</h1>
        
        {/* Rendering Time Badge */}
        <div style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.45rem',
          backgroundColor: currentStage >= STAGES.length ? '#D1FAE5' : 'var(--bg-panel)',
          color: currentStage >= STAGES.length ? '#047857' : 'var(--primary)',
          padding: '0.35rem 0.9rem',
          borderRadius: '20px',
          border: `1px solid ${currentStage >= STAGES.length ? '#10B981' : 'var(--border)'}`,
          fontSize: '0.88rem',
          fontWeight: 700,
          marginBottom: '2rem',
          transition: 'all 0.2s ease'
        }}>
          <Clock size={16} color={currentStage >= STAGES.length ? "#047857" : "var(--accent)"} />
          <span>{currentStage >= STAGES.length ? `Completed in ${elapsedFormatted}s` : `Rendering Time: ${elapsedFormatted}s`}</span>
        </div>
        
        <div className="card" style={{ textAlign: 'left' }}>
          <div style={{ height: '8px', backgroundColor: 'var(--bg-panel)', borderRadius: '4px', overflow: 'hidden', marginBottom: '2rem' }}>
            <motion.div 
              initial={{ width: 0 }} 
              animate={{ width: `${progressPercent}%` }} 
              transition={{ duration: 0.4 }}
              style={{ height: '100%', backgroundColor: currentStage >= STAGES.length ? 'var(--success)' : 'var(--primary)' }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            {STAGES.map((stage, idx) => {
              const isPast = idx < currentStage;
              const isCurrent = idx === currentStage;
              const isFuture = idx > currentStage;
              
              const Icon = stage.icon;
              
              return (
                <div key={stage.id} style={{ display: 'flex', alignItems: 'center', gap: '1rem', opacity: isFuture ? 0.4 : 1 }}>
                  {isPast ? (
                    <CheckCircle2 size={24} color="var(--success)" />
                  ) : isCurrent ? (
                    <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1.5, ease: "linear" }}>
                      <CircleDashed size={24} color="var(--accent)" />
                    </motion.div>
                  ) : (
                    <CircleDashed size={24} color="var(--text-muted)" />
                  )}
                  
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div style={{ padding: '0.5rem', backgroundColor: isCurrent ? 'var(--primary-light)' : 'var(--bg-panel)', borderRadius: '8px' }}>
                      <Icon size={20} color={isCurrent ? "var(--primary)" : (isPast ? "var(--success)" : "var(--text-muted)")} />
                    </div>
                    <span style={{ fontSize: '1.125rem', fontWeight: isCurrent ? 700 : (isPast ? 600 : 500), color: isCurrent ? 'var(--primary)' : 'var(--text-main)' }}>
                      {stage.label}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProcessingPage;
