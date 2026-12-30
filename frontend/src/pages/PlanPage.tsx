import React, { useEffect, useState } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { useAppStore } from '../store/session';
import { apiClient } from '../api/client';
import { Check, FileSearch, AlertTriangle, ArrowRight, Zap, ShieldCheck, Activity } from 'lucide-react';
import { motion } from 'framer-motion';

const PlanPage: React.FC = () => {
  const navigate = useNavigate();
  const { sessionId, provider, apiKey, plan, documentModel, audit, setAnalysisResults, updatePlanItem, setStrictMode } = useAppStore();
  
  const [isAnalyzing, setIsAnalyzing] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [scanStep, setScanStep] = useState(0);
  const [tipIndex, setTipIndex] = useState(0);

  const scanSteps = [
    'Parsing OOXML structure & styles...',
    'Detecting headings, lists & tables...',
    'Auditing spacing, margins & pagination...',
    'Building your formatting plan...',
  ];

  const tips = [
    'DocTer preserves 100% of your original text, dates, and hyperlinks.',
    'Single-page resumes get 2x faster recruiter scans.',
    'Consistent heading hierarchy improves ATS & reader clarity.',
  ];

  useEffect(() => {
    if (!isAnalyzing) return;
    const stepTimer = setInterval(() => {
      setScanStep((prev) => (prev < scanSteps.length - 1 ? prev + 1 : prev));
    }, 1500);
    const tipTimer = setInterval(() => {
      setTipIndex((prev) => (prev + 1) % tips.length);
    }, 3200);
    return () => {
      clearInterval(stepTimer);
      clearInterval(tipTimer);
    };
  }, [isAnalyzing]);

  useEffect(() => {
    if (!sessionId) return;
    
    // If we already have a plan for this session, skip analysis (back button behavior)
    if (plan && documentModel) {
      setIsAnalyzing(false);
      return;
    }

    const runAnalysis = async () => {
      try {
        const res = await apiClient.analyzeDocument(sessionId, provider, apiKey);
        setAnalysisResults(res.document, res.plan, res.audit);
      } catch (err: any) {
        setError(err.message || 'Analysis failed');
      } finally {
        setIsAnalyzing(false);
      }
    };
    
    runAnalysis();
  }, [sessionId, provider, apiKey, plan, documentModel, setAnalysisResults]);

  if (!sessionId) return <Navigate to="/" replace />;

  if (isAnalyzing) {
    return (
      <div className="container flex-center" style={{ minHeight: '65vh', flexDirection: 'column', gap: '1.5rem' }}>
        {/* Document X-Ray Scanner */}
        <div
          style={{
            position: 'relative',
            width: '130px',
            height: '168px',
            backgroundColor: 'var(--bg-card)',
            border: '1.5px solid var(--border)',
            borderRadius: '10px',
            padding: '14px',
            boxShadow: '0 8px 24px rgba(0,0,0,0.06)',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <div style={{ width: '55%', height: '8px', borderRadius: '4px', backgroundColor: 'var(--accent)', opacity: 0.85 }} />
          <div style={{ width: '85%', height: '5px', borderRadius: '3px', backgroundColor: 'var(--border)' }} />
          <div style={{ width: '72%', height: '5px', borderRadius: '3px', backgroundColor: 'var(--border)' }} />
          <div style={{ width: '90%', height: '5px', borderRadius: '3px', backgroundColor: 'var(--border)', marginTop: '4px' }} />
          <div style={{ width: '65%', height: '5px', borderRadius: '3px', backgroundColor: 'var(--border)' }} />
          <div style={{ width: '80%', height: '5px', borderRadius: '3px', backgroundColor: 'var(--border)', marginTop: '4px' }} />
          <div style={{ width: '50%', height: '5px', borderRadius: '3px', backgroundColor: 'var(--border)' }} />

          {/* Sweeping Laser Bar */}
          <motion.div
            animate={{ top: ['0%', '92%', '0%'] }}
            transition={{ repeat: Infinity, duration: 2.2, ease: 'easeInOut' }}
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              height: '3px',
              backgroundColor: 'var(--accent)',
              boxShadow: '0 0 12px 3px var(--accent)',
              opacity: 0.85,
            }}
          />
        </div>

        <div style={{ textAlign: 'center' }}>
          <h2 className="h2" style={{ marginBottom: '0.35rem' }}>Analyzing Document & Auditing Health...</h2>
          <p className="text-muted" style={{ margin: 0, fontSize: '0.9rem' }}>{tips[tipIndex]}</p>
        </div>

        {/* Live Step-by-Step Checklist */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.5rem',
            width: '100%',
            maxWidth: '340px',
            padding: '1rem 1.25rem',
            backgroundColor: 'var(--bg-panel)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-md)',
          }}
        >
          {scanSteps.map((label, idx) => {
            const done = idx < scanStep;
            const active = idx === scanStep;
            return (
              <div
                key={label}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.6rem',
                  fontSize: '0.84rem',
                  color: done || active ? 'var(--text-main)' : 'var(--text-muted)',
                  fontWeight: active ? 600 : 400,
                }}
              >
                <span
                  style={{
                    width: '16px',
                    height: '16px',
                    borderRadius: '50%',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '10px',
                    backgroundColor: done ? '#DCFCE7' : active ? 'var(--accent)' : 'var(--border)',
                    color: done ? '#166534' : active ? '#FFFFFF' : 'var(--text-muted)',
                  }}
                >
                  {done ? '✓' : idx + 1}
                </span>
                <span>{label}</span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (error || !plan) {
    return (
      <div className="container" style={{ textAlign: 'center', marginTop: '4rem' }}>
        <h2 className="h2" style={{ color: 'var(--error)' }}>Analysis Failed</h2>
        <p className="text-muted">{error}</p>
        <button className="btn btn-primary" onClick={() => navigate(-1)} style={{ marginTop: '2rem' }}>Go Back</button>
      </div>
    );
  }

  // Count low confidence items
  const lowConfItems = documentModel?.elements.filter(e => e.confidence && e.confidence < 0.70) || [];

  const handleInstantFix = () => {
    // Enable all items in plan including strict cleanup
    plan.items.forEach(item => updatePlanItem(item.id, true));
    setStrictMode(true);
    navigate('/processing');
  };

  const healthScore = audit?.health_score ?? 85;
  const healthColor = healthScore >= 85 ? '#059669' : healthScore >= 60 ? '#D97706' : '#DC2626';

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="container">
      <div style={{ maxWidth: '960px', margin: '0 auto' }}>
        
        {/* Banner with 1-Click Instant Auto-Fix */}
        <div style={{
          backgroundColor: 'var(--primary)',
          color: 'white',
          padding: '1.5rem 2rem',
          borderRadius: 'var(--radius-lg)',
          marginBottom: '2rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          boxShadow: 'var(--shadow-md)'
        }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1.25rem', fontWeight: 700, marginBottom: '0.25rem' }}>
              <Zap size={24} color="var(--warning)" fill="var(--warning)" /> Instant Auto-Fix Ready
            </div>
            <p style={{ margin: 0, opacity: 0.85, fontSize: '0.95rem' }}>
              Auto-fix typography, table alignment, list styles, and empty spaces in 1-click.
            </p>
          </div>
          <button 
            className="btn" 
            onClick={handleInstantFix}
            style={{
              backgroundColor: 'white',
              color: 'var(--primary)',
              fontWeight: 700,
              fontSize: '1rem',
              padding: '0.75rem 1.5rem',
              border: 'none',
              boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
              cursor: 'pointer'
            }}
          >
            Run Auto-Fix
          </button>
        </div>

        <h1 className="h1" style={{ marginBottom: '0.5rem' }}>Formatting Plan & Health Audit</h1>
        <p className="text-muted" style={{ marginBottom: '2rem', fontSize: '1.125rem' }}>
          Review the document audit score and select formatting improvements.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: window.innerWidth <= 768 ? '1fr' : '1fr 2fr', gap: '2rem', marginBottom: '3rem' }}>
          
          {/* Left Column: Health Score & Structure Summary */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            
            {/* Health Score Card */}
            <div className="card" style={{ textAlign: 'center', padding: '1.5rem' }}>
              <div style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.5rem' }}>
                Document Health Score
              </div>
              <div style={{ fontSize: '3rem', fontWeight: 800, color: healthColor, lineHeight: 1 }}>
                {healthScore}<span style={{ fontSize: '1.25rem', color: 'var(--text-muted)' }}>/100</span>
              </div>
              <div style={{ marginTop: '0.75rem', fontSize: '0.85rem', color: healthColor, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem' }}>
                <Activity size={16} /> {healthScore >= 85 ? 'Good Structure' : healthScore >= 60 ? 'Moderate Fixes Needed' : 'Requires Major Cleanup'}
              </div>
            </div>

            {/* Structure Summary Card */}
            <div className="card" style={{ backgroundColor: 'var(--primary)', color: 'white' }}>
              <h3 style={{ fontSize: '1.125rem', fontWeight: 600, marginBottom: '1rem', borderBottom: '1px solid rgba(255,255,255,0.2)', paddingBottom: '0.5rem' }}>
                Detected Structure
              </h3>
              <div className="mono" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <div className="flex-between"><span>Title:</span> <span>{plan.summary['title'] || 0}</span></div>
                <div className="flex-between"><span>Heading 1:</span> <span>{plan.summary['heading_1'] || 0}</span></div>
                <div className="flex-between"><span>Heading 2:</span> <span>{plan.summary['heading_2'] || 0}</span></div>
                <div className="flex-between"><span>Heading 3:</span> <span>{plan.summary['heading_3'] || 0}</span></div>
                <div className="flex-between" style={{ marginTop: '0.5rem', paddingTop: '0.5rem', borderTop: '1px solid rgba(255,255,255,0.1)' }}>
                  <span>Paragraphs:</span> <span>{plan.summary['body_paragraph'] || 0}</span>
                </div>
                <div className="flex-between"><span>Lists:</span> <span>{plan.summary['list_item'] || 0}</span></div>
                <div className="flex-between"><span>Tables:</span> <span>{plan.summary['table'] || 0}</span></div>
              </div>
            </div>
            
            {lowConfItems.length > 0 && (
              <div style={{ padding: '1rem', backgroundColor: '#FEF3C7', border: '1px solid #F59E0B', borderRadius: 'var(--radius-md)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#D97706', fontWeight: 600, marginBottom: '0.5rem' }}>
                  <AlertTriangle size={18} /> Low Confidence Notice
                </div>
                <p style={{ fontSize: '0.85rem', color: '#92400E', margin: 0 }}>
                  {lowConfItems.length} elements had low confidence classification. They were categorized as Body Paragraphs.
                </p>
              </div>
            )}
          </div>

          {/* Right Column: Audit Findings & Suggested Changes */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            
            {/* Audit Findings Card */}
            {audit && audit.issues && audit.issues.length > 0 && (
              <div className="card" style={{ borderColor: 'rgba(217, 119, 6, 0.3)', backgroundColor: 'rgba(251, 191, 36, 0.04)' }}>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 600, marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#B45309' }}>
                  <ShieldCheck size={20} /> Diagnostic Audit Issues ({audit.issue_count})
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {audit.issues.map((iss, i) => (
                    <div key={i} style={{ padding: '0.75rem 1rem', backgroundColor: 'white', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                        <span style={{ fontWeight: 600, fontSize: '0.95rem', color: 'var(--text-main)' }}>{iss.title}</span>
                        <span style={{ fontSize: '0.75rem', padding: '0.15rem 0.5rem', borderRadius: '4px', backgroundColor: iss.severity === 'warning' ? '#FEE2E2' : '#FEF3C7', color: iss.severity === 'warning' ? '#991B1B' : '#92400E', fontWeight: 600 }}>
                          {iss.impact}
                        </span>
                      </div>
                      <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: 0 }}>{iss.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Suggested Changes Options */}
            <div className="card">
              <h3 style={{ fontSize: '1.25rem', fontWeight: 600, marginBottom: '1.5rem' }}>Suggested Formatting Actions</h3>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {plan.items.map(item => (
                  <div 
                    key={item.id} 
                    style={{ 
                      display: 'flex', 
                      alignItems: 'center', 
                      gap: '1rem',
                      padding: '1rem',
                      backgroundColor: item.enabled ? 'var(--bg-panel)' : 'white',
                      border: '1px solid',
                      borderColor: item.enabled ? 'var(--accent)' : 'var(--border)',
                      borderRadius: 'var(--radius-md)',
                      cursor: 'pointer',
                      transition: 'all 0.2s ease'
                    }}
                    onClick={() => updatePlanItem(item.id, !item.enabled)}
                  >
                    <div style={{ 
                      width: '24px', height: '24px', 
                      borderRadius: '4px', 
                      backgroundColor: item.enabled ? 'var(--accent)' : 'transparent',
                      border: item.enabled ? 'none' : '2px solid var(--border)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}>
                      {item.enabled && <Check size={16} color="white" strokeWidth={3} />}
                    </div>
                    <span style={{ fontSize: '1rem', fontWeight: 500, color: item.enabled ? 'var(--text-main)' : 'var(--text-muted)' }}>
                      {item.description}
                    </span>
                  </div>
                ))}
              </div>
            </div>

          </div>
          
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem' }}>
          <button className="btn btn-secondary" onClick={() => navigate(-1)}>Back</button>
          <button className="btn btn-primary" onClick={() => navigate('/processing')}>
            Approve & Process <ArrowRight size={18} style={{ marginLeft: '0.5rem' }} />
          </button>
        </div>
      </div>
    </motion.div>
  );
};

export default PlanPage;
