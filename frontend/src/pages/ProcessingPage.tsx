import React, { useEffect, useState } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { useAppStore } from '../store/session';
import { apiClient } from '../api/client';
import { motion } from 'framer-motion';
import { CheckCircle2, CircleDashed, FileSearch, Paintbrush, AlignLeft, LayoutPanelLeft } from 'lucide-react';

const STAGES = [
  { id: 'parsing', label: 'Parsing Document', icon: FileSearch },
  { id: 'classifying', label: 'Classifying Structure', icon: AlignLeft },
  { id: 'formatting', label: 'Applying Template', icon: Paintbrush },
  { id: 'rendering', label: 'Rendering Preview', icon: LayoutPanelLeft },
];

const ProcessingPage: React.FC = () => {
  const navigate = useNavigate();
  const { sessionId, plan, selectedTemplate, strictMode, resumeMode } = useAppStore();
  const [currentStage, setCurrentStage] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!sessionId || !plan) return;

    let isMounted = true;

    const runFormatting = async () => {
      try {
        // Stage 1 & 2 progress simulation while API initializes
        const stageInterval = setInterval(() => {
          setCurrentStage(prev => (prev < 2 ? prev + 1 : prev));
        }, 800);

        // 1. Run core document formatting pipeline
        await apiClient.approvePlan(sessionId, plan, selectedTemplate, strictMode, resumeMode);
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
          setCurrentStage(STAGES.length); // All 4 stages complete

          // Brief delay so user sees 100% checkmarks
          setTimeout(() => {
            navigate('/preview');
          }, 600);
        }
      } catch (err: any) {
        if (isMounted) {
          setError(err.message || 'Formatting failed');
        }
      }
    };

    runFormatting();

    return () => {
      isMounted = false;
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

  return (
    <div className="container flex-center" style={{ minHeight: '60vh' }}>
      <div style={{ maxWidth: '600px', width: '100%', textAlign: 'center' }}>
        <h1 className="h1" style={{ textAlign: 'center', marginBottom: '2rem' }}>Formatting your Document</h1>
        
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
