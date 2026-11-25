import React, { useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { 
  Sparkles, FileText, Scan, Cpu, Layout, 
  Split, ShieldCheck, Download, ArrowRight, CheckCircle2, AlertTriangle
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { apiClient } from '../api/client';
import { useAppStore } from '../store/session';

gsap.registerPlugin(ScrollTrigger);

export const InteractiveStorytelling: React.FC = () => {
  const navigate = useNavigate();
  const setSession = useAppStore(state => state.setSession);
  
  const storyContainerRef = useRef<HTMLDivElement>(null);
  const docSheetRef = useRef<HTMLDivElement>(null);
  const scannerBeamRef = useRef<HTMLDivElement>(null);

  const [activeStage, setActiveStage] = useState(1);
  const [ocrLabels, setOcrLabels] = useState<string[]>([]);
  const [aiIconProgress, setAiIconProgress] = useState<number>(0);
  const [scanProgressPct, setScanProgressPct] = useState<number>(0);
  const [isUploading, setIsUploading] = useState(false);

  const handleSampleClick = async (sampleType: string) => {
    setIsUploading(true);
    try {
      const result = await apiClient.createSampleSession(sampleType);
      setSession(result.session_id, result.filename);
      navigate('/template');
    } catch (err: any) {
      alert('Failed to create sample document: ' + err.message);
    } finally {
      setIsUploading(false);
    }
  };

  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (isMobile) return; // Skip GSAP ScrollTrigger timeline pin on mobile

    const ctx = gsap.context(() => {
      const moveX = '16vw';
      const endPin = '+=5200';

      // Pinned GSAP ScrollTrigger timeline contained strictly within this section
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: storyContainerRef.current,
          start: 'top top',
          end: endPin,
          pin: true,
          anticipatePin: 1,
          scrub: 1.2,
          onUpdate: (self) => {
            const p = self.progress;
            if (p < 0.14) setActiveStage(1);
            else if (p < 0.28) setActiveStage(2);
            else if (p < 0.42) setActiveStage(3);
            else if (p < 0.56) setActiveStage(4);
            else if (p < 0.70) setActiveStage(5);
            else if (p < 0.85) setActiveStage(6);
            else setActiveStage(7);
          }
        }
      });

      // Document movement animation across pinned stages inside container
      tl.to(docSheetRef.current, {
        x: moveX,
        rotationZ: 3,
        scale: 0.96,
        duration: 1.5,
        ease: 'power1.inOut'
      })
      .to(docSheetRef.current, {
        x: `-${moveX}`,
        rotationZ: -3,
        scale: 1.04,
        duration: 1.5,
        ease: 'power1.inOut'
      })
      .to(docSheetRef.current, {
        x: '0vw',
        rotationZ: 0,
        scale: 1.0,
        duration: 1.5,
        ease: 'power1.inOut'
      });

      // Full-Document Scanner Beam Sweep Across Whole Document (0% to 100%)
      if (scannerBeamRef.current) {
        tl.fromTo(scannerBeamRef.current,
          { top: '0%' },
          { top: '100%', duration: 1.5, ease: 'none',
            onUpdate: function() {
              const p = this.progress();
              setScanProgressPct(Math.floor(p * 100));
              const labels = [];
              if (p > 0.15) labels.push('Title Heading');
              if (p > 0.38) labels.push('Paragraph Block');
              if (p > 0.62) labels.push('List Items');
              if (p > 0.82) labels.push('Table Grid');
              setOcrLabels(labels);
            }
          }, 0.5
        );
      }

      // AI Icon progress counter
      tl.to({}, {
        duration: 1.5,
        onUpdate: function() {
          setAiIconProgress(Math.floor(this.progress() * 5));
        }
      }, 1.8);
    }, storyContainerRef);

    return () => ctx.revert();
  }, [isMobile]);

  const PIPELINE_STAGES = [
    { id: 1, name: '1. Raw Draft' },
    { id: 2, name: '2. OCR Scan' },
    { id: 3, name: '3. AI Vectors' },
    { id: 4, name: '4. Grid Guides' },
    { id: 5, name: '5. Typography' },
    { id: 6, name: '6. Lists & Tables' },
    { id: 7, name: '7. Final Result' },
  ];

  return (
    <div
      ref={storyContainerRef}
      style={{
        position: 'relative',
        width: '100%',
        height: isMobile ? 'auto' : '100dvh',
        backgroundColor: 'var(--bg-main)',
        color: 'var(--primary)',
        overflow: isMobile ? 'visible' : 'hidden',
        borderTop: '1px solid var(--border)',
        paddingTop: isMobile ? '2rem' : 0,
        paddingBottom: isMobile ? '3rem' : 0,
        zIndex: 10,
      }}
    >
      {/* MOBILE STAGE TABS BAR */}
      {isMobile && (
        <div style={{ padding: '0 1rem', marginBottom: '1.25rem' }}>
          <div style={{ fontSize: '0.72rem', fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '0.6rem' }}>
            Pipeline Tour · Stage {activeStage}/7
          </div>
          <div style={{ display: 'flex', gap: '0.45rem', overflowX: 'auto', paddingBottom: '0.5rem', scrollbarWidth: 'none' }}>
            {PIPELINE_STAGES.map((stg) => (
              <button
                key={stg.id}
                onClick={() => setActiveStage(stg.id)}
                style={{
                  padding: '0.4rem 0.8rem',
                  borderRadius: '6px',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  backgroundColor: activeStage === stg.id ? 'var(--accent)' : 'var(--bg-card)',
                  color: activeStage === stg.id ? 'white' : 'var(--primary)',
                  border: `1px solid ${activeStage === stg.id ? 'var(--accent)' : 'var(--border)'}`,
                  whiteSpace: 'nowrap',
                  cursor: 'pointer',
                  boxShadow: 'none',
                  transition: 'all 0.15s ease'
                }}
              >
                {stg.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 2-COLUMN LAYOUT: LEFT SIDE DETAILED TEXT STAGES, RIGHT SIDE FLOATING DOCUMENT */}
      <div className="interactive-story-container" style={{ maxWidth: '1240px', height: isMobile ? 'auto' : '100%', margin: '0 auto', padding: isMobile ? '0 1rem' : '2rem 1.5rem', display: 'flex', flexDirection: isMobile ? 'column' : 'row', alignItems: 'center', justifyContent: 'space-between', gap: isMobile ? '1.5rem' : '3rem', position: 'relative' }}>
        
        {/* LEFT STAGE CONTENT PANEL */}
        <div style={{ flex: 1, maxWidth: '540px', zIndex: 20 }}>
          
          <div style={{ fontSize: '0.74rem', fontFamily: 'var(--font-mono)', fontWeight: 600, padding: '0.35rem 0.85rem', borderRadius: '4px', backgroundColor: 'var(--accent-subtle)', color: 'var(--accent)', border: '1px solid var(--border)', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', marginBottom: '1.25rem', letterSpacing: '0.06em' }}>
            <Sparkles size={13} /> PIPELINE TOUR · STAGE {activeStage} OF 7
          </div>

          {/* STAGE 1 */}
          {activeStage === 1 && (
            <div>
              <h2 style={{ fontSize: '2.1rem', fontWeight: 800, margin: '0 0 0.75rem 0', letterSpacing: '-0.02em', color: 'var(--primary)' }}>
                1. Raw Unformatted Draft Analysis
              </h2>
              <p className="text-muted" style={{ fontSize: '1rem', lineHeight: 1.65, margin: '0 0 1.25rem 0' }}>
                Unformatted Word documents often suffer from inconsistent typography, irregular lowercase titles (e.g. <em>"what is docter?"</em>), Times New Roman font defaults, double spaces, and jagged list markers.
              </p>
              <div style={{ backgroundColor: 'var(--bg-panel)', padding: '0.85rem 1.1rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.88rem', color: 'var(--primary)', marginBottom: '1.25rem' }}>
                <strong>Detects:</strong> 3 Spacing Anomalies, 2 Font Style Mismatches, and Raw Asterisk List Markers.
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                Scroll down to scan structural hierarchy <ArrowRight size={15} />
              </div>
            </div>
          )}

          {/* STAGE 2 */}
          {activeStage === 2 && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <Scan size={26} color="var(--accent)" />
                <h2 style={{ fontSize: '2rem', fontWeight: 700, margin: 0, color: 'var(--primary)' }}>2. Full-Document Structural Scan</h2>
              </div>
              <p className="text-muted" style={{ fontSize: '1rem', lineHeight: 1.65, marginBottom: '1.25rem' }}>
                A high-precision laser beam sweeps across the entire page from top to bottom, tokenizing paragraphs and assigning semantic roles to Title Headings, Subsections, Body Text, and List Items.
              </p>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
                {['Title Heading', 'Paragraph Block', 'List Items', 'Table Grid'].map((label, idx) => (
                  <span
                    key={idx}
                    style={{
                      fontSize: '0.8rem', fontWeight: 600, padding: '0.35rem 0.8rem', borderRadius: '6px',
                      backgroundColor: 'var(--bg-panel)',
                      color: ocrLabels.includes(label) ? 'var(--text-main)' : 'var(--text-muted)',
                      border: '1px solid var(--border)'
                    }}
                  >
                    ✓ {label}
                  </span>
                ))}
              </div>
              <p className="text-muted" style={{ fontSize: '0.85rem', margin: 0 }}>
                Scan Progress: <strong>{scanProgressPct}% Complete</strong>
              </p>
            </div>
          )}

          {/* STAGE 3 */}
          {activeStage === 3 && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <Cpu size={26} color="var(--success)" />
                <h2 style={{ fontSize: '2rem', fontWeight: 700, margin: 0, color: 'var(--primary)' }}>3. AI Core Vector Optimization</h2>
              </div>
              <p className="text-muted" style={{ fontSize: '1rem', lineHeight: 1.65, marginBottom: '1.25rem' }}>
                The document sheet is indexed as FastEmbed converts text chunks for Pinecone vector storage and Groq Llama 3.3 real-time Q&A integration.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem' }}>
                {['Typography', 'Alignment', 'Margins', 'Spacing', 'Tables', 'Lists'].map((feat, idx) => (
                  <div
                    key={idx}
                    style={{
                      padding: '0.65rem', borderRadius: '6px', textAlign: 'center',
                      backgroundColor: idx <= aiIconProgress ? 'var(--success-subtle)' : 'var(--bg-panel)',
                      border: idx <= aiIconProgress ? '1px solid var(--success)' : '1px solid var(--border)',
                      color: idx <= aiIconProgress ? 'var(--success)' : 'var(--text-muted)',
                      fontWeight: 600, fontSize: '0.85rem'
                    }}
                  >
                    ✓ {feat}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* STAGE 4 */}
          {activeStage === 4 && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <Layout size={26} color="var(--accent)" />
                <h2 style={{ fontSize: '2rem', fontWeight: 700, margin: 0, color: 'var(--primary)' }}>4. Proportional Grid & Margin Guides</h2>
              </div>
              <p className="text-muted" style={{ fontSize: '1rem', lineHeight: 1.65, marginBottom: '1.25rem' }}>
                1.0-inch margin guide boundaries and horizontal baseline rulers snap onto the page perimeter, preventing text overflowing and enforcing uniform paragraph padding.
              </p>
              <div style={{ backgroundColor: 'var(--bg-panel)', padding: '0.85rem 1.1rem', borderRadius: '6px', border: '1px solid var(--border)', fontSize: '0.88rem', color: 'var(--primary)' }}>
                <strong>Enforced Bounds:</strong> Top/Bottom 1.0", Left/Right 1.0", Line Height 1.15x.
              </div>
            </div>
          )}

          {/* STAGE 5 */}
          {activeStage === 5 && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <Split size={26} color="var(--ink-warm)" />
                <h2 style={{ fontSize: '2rem', fontWeight: 700, margin: 0, color: 'var(--primary)' }}>5. Corporate Navy Typography Styling</h2>
              </div>
              <p className="text-muted" style={{ fontSize: '1rem', lineHeight: 1.65, marginBottom: '1.25rem' }}>
                The title heading transforms into bold <strong>Corporate Navy Blue</strong> (<code>#1E3A8A</code>), body text normalizes to clean Calibri 11pt, and raw asterisks are replaced with native round bullet points (<code>•</code>).
              </p>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.82rem', padding: '0.25rem 0.65rem', borderRadius: '4px', backgroundColor: 'var(--accent-subtle)', color: 'var(--accent)', fontWeight: 700, border: '1px solid var(--border)' }}>
                  Calibri 11pt Body
                </span>
                <span style={{ fontSize: '0.82rem', padding: '0.25rem 0.65rem', borderRadius: '4px', backgroundColor: 'var(--success-subtle)', color: 'var(--success)', fontWeight: 700, border: '1px solid var(--border)' }}>
                  Native List Indents
                </span>
              </div>
            </div>
          )}

          {/* STAGE 6 */}
          {activeStage === 6 && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <ShieldCheck size={26} color="var(--success)" />
                <h2 style={{ fontSize: '2rem', fontWeight: 700, margin: 0, color: 'var(--primary)' }}>6. Enterprise Compliance & Quality Audit</h2>
              </div>
              <p className="text-muted" style={{ fontSize: '0.95rem', lineHeight: 1.6, marginBottom: '1rem' }}>
                An automated quality check verifies heading proportions, margin symmetry, and widow/orphan line protection.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                {['✓ 60/40 Asymmetric Heading Hierarchy Verified', '✓ Uniform 1.0-inch Margin Audit Passed', '✓ Native Bullet List Formatting Standardized', '✓ Widow / Orphan Paragraph Control Active'].map((item, idx) => (
                  <div key={idx} style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--primary)', padding: '0.55rem 0.85rem', borderRadius: '6px', backgroundColor: 'var(--bg-panel)', border: '1px solid var(--border)' }}>
                    {item}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* STAGE 7 */}
          {activeStage === 7 && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <Download size={26} color="var(--accent)" />
                <h2 style={{ fontSize: '2rem', fontWeight: 700, margin: 0, color: 'var(--primary)' }}>7. Publication-Ready Export Studio</h2>
              </div>
              <p className="text-muted" style={{ fontSize: '1rem', lineHeight: 1.65, marginBottom: '1.5rem' }}>
                Your document has completed its full lifecycle transformation. Download formatted Word (.docx) files or high-resolution PDF documents in 1 click.
              </p>
              <button
                onClick={() => handleSampleClick('report')}
                className="btn btn-primary"
                disabled={isUploading}
                style={{ padding: '0.65rem 1.4rem', fontSize: '0.95rem', gap: '0.5rem' }}
              >
                <Sparkles size={16} /> {isUploading ? 'Loading...' : 'Try Sample Document Now'}
              </button>
            </div>
          )}

        </div>

        {/* RIGHT SIDE FLOATING DOCUMENT CHARACTER SHEET ("WHAT IS DOCTER?" EXAMPLE) */}
        <div style={{ flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', position: 'relative', zIndex: 15 }}>
          <div
            ref={docSheetRef}
            style={{
              position: 'relative',
              width: '360px',
              height: '480px',
              backgroundColor: '#FFFFFF',
              borderRadius: '8px',
              boxShadow: '0 20px 45px -12px rgba(20,20,19,0.14), 0 0 0 1px var(--border-strong)',
              padding: activeStage >= 4 ? '2rem' : '1.5rem',
              color: '#141413',
              fontFamily: activeStage >= 5 ? 'Calibri, sans-serif' : '"Times New Roman", Times, serif',
              willChange: 'transform, clip-path',
              overflow: 'hidden',
              transition: 'all 0.4s ease',
            }}
          >

            {/* STAGE 4: PROPORTIONAL GRID MARGIN GUIDES OVERLAY */}
            {activeStage === 4 && (
              <>
                <div style={{ position: 'absolute', top: 0, bottom: 0, left: '2rem', width: '1px', borderLeft: '1px dashed var(--accent)', zIndex: 30 }} />
                <div style={{ position: 'absolute', top: 0, bottom: 0, right: '2rem', width: '1px', borderRight: '1px dashed var(--accent)', zIndex: 30 }} />
                <div style={{ position: 'absolute', top: '2rem', left: 0, right: 0, height: '1px', borderTop: '1px dashed var(--accent)', zIndex: 30 }} />
                <div style={{ position: 'absolute', bottom: '2rem', left: 0, right: 0, height: '1px', borderBottom: '1px dashed var(--accent)', zIndex: 30 }} />
                <div style={{ position: 'absolute', top: '0.45rem', right: '0.6rem', fontSize: '0.65rem', fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--accent)', backgroundColor: 'var(--accent-light)', border: '1px solid var(--border)', padding: '0.1rem 0.4rem', borderRadius: '3px', zIndex: 35 }}>
                  MARGIN: 1.0 IN
                </div>
              </>
            )}

            {/* STAGE 2: PRECISION DRAFTING RULER SCANLINE */}
            {activeStage === 2 && (
              <div
                ref={scannerBeamRef}
                style={{
                  position: 'absolute', left: 0, right: 0, height: '2px',
                  backgroundColor: 'var(--ink-warm)',
                  boxShadow: '0 2px 8px rgba(154, 74, 36, 0.25)',
                  zIndex: 40
                }}
              >
                <span style={{ position: 'absolute', right: '0.5rem', top: '-16px', fontSize: '0.6rem', fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--ink-warm)', letterSpacing: '0.06em' }}>
                  SCAN {scanProgressPct}%
                </span>
              </div>
            )}

            {/* DOCUMENT HEADER / TITLE STAGE EVOLUTION */}
            <div style={{
              borderBottom: activeStage >= 5 ? '2px solid #E2DDD4' : '1px solid #CCC5B9',
              paddingBottom: '0.65rem',
              marginBottom: '0.85rem',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center'
            }}>
              <div>
                <div style={{
                  fontSize: '0.72rem', fontWeight: 700,
                  color: activeStage >= 5 ? '#1E3A5F' : '#6F6C65',
                  textTransform: activeStage >= 5 ? 'uppercase' : 'lowercase',
                  letterSpacing: activeStage >= 5 ? '0.05em' : 'normal'
                }}>
                  {activeStage < 5 ? 'what is docter?' : 'WHAT IS DOCTER?'}
                </div>
                <div style={{ fontSize: '0.85rem', fontWeight: activeStage >= 5 ? 700 : 400, color: activeStage >= 5 ? '#141413' : '#3D3B37' }}>
                  1. AI Document Formatter & Studio
                </div>
              </div>
              <FileText size={18} color={activeStage >= 5 ? '#2D5A43' : '#8E897F'} />
            </div>

            {/* STAGE 1 & 2: UNPARSED MESSY PARAGRAPH */}
            {activeStage <= 2 && (
              <div style={{ fontSize: '0.78rem', color: '#6F6C65', lineHeight: 1.9, marginBottom: '0.85rem', position: 'relative' }}>
                <span style={{ backgroundColor: 'rgba(155, 44, 44, 0.09)', color: '#9B2C2C', padding: '0.1rem 0.35rem', borderRadius: '3px', fontSize: '0.68rem', fontFamily: 'var(--font-mono)', fontWeight: 600, marginRight: '0.3rem' }}>
                  ! SPACING
                </span>
                Docter   is an  AI  powered  document   formatter  that   turns messy   Word   files   into   publication  ready  masterpieces.
              </div>
            )}

            {/* STAGE 3, 4, 5, 6, 7: CLEANED "WHAT IS DOCTER" PARAGRAPH */}
            {activeStage >= 3 && (
              <div style={{ fontSize: '0.8rem', color: '#3D3B37', lineHeight: activeStage >= 5 ? 1.5 : 1.7, marginBottom: '0.85rem', transition: 'all 0.3s ease' }}>
                Docter is an AI-powered document formatter that turns messy Word files into publication-ready masterpieces with 60/40 typography and streaming Q&A.
              </div>
            )}

            {/* LIST ITEMS STAGE EVOLUTION */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', fontSize: '0.78rem', color: '#3D3B37', paddingLeft: activeStage >= 4 ? '1rem' : '0', transition: 'all 0.3s ease' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                {activeStage >= 5 ? (
                  <div style={{ width: '5px', height: '5px', borderRadius: '50%', backgroundColor: '#1E3A5F' }} />
                ) : (
                  <span style={{ color: '#9B2C2C', fontWeight: 700 }}>* </span>
                )}
                <span>What is Docter? Automated document cleaner.</span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                {activeStage >= 5 ? (
                  <div style={{ width: '5px', height: '5px', borderRadius: '50%', backgroundColor: '#1E3A5F' }} />
                ) : (
                  <span style={{ color: '#9B2C2C', fontWeight: 700 }}>* </span>
                )}
                <span>What does it do? Formats layout & margins.</span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                {activeStage >= 5 ? (
                  <div style={{ width: '5px', height: '5px', borderRadius: '50%', backgroundColor: '#1E3A5F' }} />
                ) : (
                  <span style={{ color: '#9B2C2C', fontWeight: 700 }}>* </span>
                )}
                <span>How does Q&A work? Streams AI answers via Groq.</span>
              </div>
            </div>

            {/* STAGE 6: AUDIT BADGES OVERLAY */}
            {activeStage >= 6 && (
              <div style={{ marginTop: '1rem', paddingTop: '0.65rem', borderTop: '1px dashed #CCC5B9', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                <div style={{ fontSize: '0.68rem', fontFamily: 'var(--font-mono)', fontWeight: 600, color: '#2D5A43', backgroundColor: 'rgba(45, 90, 67, 0.09)', padding: '0.2rem 0.5rem', borderRadius: '3px', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                  <CheckCircle2 size={11} /> 60/40 Hierarchy Verified
                </div>
                <div style={{ fontSize: '0.68rem', fontFamily: 'var(--font-mono)', fontWeight: 600, color: '#2D5A43', backgroundColor: 'rgba(45, 90, 67, 0.09)', padding: '0.2rem 0.5rem', borderRadius: '3px', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                  <CheckCircle2 size={11} /> Margin 1.0" Audit Passed
                </div>
              </div>
            )}

            {/* STAGE BADGE FOOTER SEAL */}
            <div style={{
              position: 'absolute', bottom: '1rem', right: '1rem',
              fontSize: '0.68rem', fontFamily: 'var(--font-mono)', fontWeight: 600, padding: '0.22rem 0.6rem', borderRadius: '4px',
              backgroundColor: activeStage >= 5 ? 'rgba(45, 90, 67, 0.09)' : 'rgba(30, 58, 95, 0.08)',
              color: activeStage >= 5 ? '#2D5A43' : '#1E3A5F',
              border: '1px solid #E2DDD4',
              display: 'flex', alignItems: 'center', gap: '0.3rem'
            }}>
              {activeStage >= 5 ? <CheckCircle2 size={11} /> : <AlertTriangle size={11} />} STAGE {activeStage}/7
            </div>

          </div>
        </div>

      </div>
    </div>
  );
};
