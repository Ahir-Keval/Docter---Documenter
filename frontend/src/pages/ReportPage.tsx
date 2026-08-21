import React, { useEffect, useState } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { useAppStore } from '../store/session';
import { apiClient, type ChangeRecord } from '../api/client';
import { Download, ArrowLeft, BarChart3, Clock, Type, List, LayoutGrid, CheckCircle, ChevronDown, ChevronUp, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const CHANGE_TYPE_COLORS: Record<string, { bg: string; text: string; label: string }> = {
  blank_removed:      { bg: '#FEF2F2', text: '#DC2626', label: '🗑️ Blank Removed' },
  font_fixed:         { bg: '#EFF6FF', text: '#2563EB', label: '🔤 Font Fixed' },
  size_fixed:         { bg: '#F0FDF4', text: '#16A34A', label: '📏 Size Fixed' },
  spacing_fixed:      { bg: '#FFFBEB', text: '#D97706', label: '↕️ Spacing Fixed' },
  double_space:       { bg: '#F5F3FF', text: '#7C3AED', label: '␣ Double Space' },
  heading_fixed:      { bg: '#F0F9FF', text: '#0284C7', label: '📌 Heading Fixed' },
  line_spacing_fixed: { bg: '#FFF7ED', text: '#EA580C', label: '📄 Line Spacing' },
  alignment_fixed:    { bg: '#F0FDF4', text: '#059669', label: '⬛ Alignment' },
};

const ReportPage: React.FC = () => {
  const navigate = useNavigate();
  const { sessionId, filename, report, setReport } = useAppStore();
  const [loading, setLoading] = useState(!report);
  const [error, setError] = useState<string | null>(null);
  const [changes, setChanges] = useState<ChangeRecord[]>([]);
  const [changeSummary, setChangeSummary] = useState<Record<string, number>>({});
  const [totalChanges, setTotalChanges] = useState(0);
  const [showChanges, setShowChanges] = useState(false);

  useEffect(() => {
    if (!sessionId || report) return;

    let isMounted = true;
    const fetchReport = async () => {
      try {
        const res = await apiClient.getReport(sessionId);
        if (isMounted) {
          setReport(res.summary);
          setChanges(res.changes || []);
          setChangeSummary(res.change_summary || {});
          setTotalChanges(res.total_changes || 0);
        }
      } catch (err: any) {
        if (isMounted) setError(err.message || 'Failed to load report');
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchReport();
    return () => { isMounted = false; };
  }, [sessionId, report, setReport]);

  if (!sessionId) return <Navigate to="/" replace />;

  if (loading) {
    return <div className="container flex-center" style={{ minHeight: '60vh' }}>Loading...</div>;
  }

  if (error || !report) {
    return <div className="container flex-center" style={{ minHeight: '60vh', color: 'var(--error)' }}>{error}</div>;
  }

  const handleDownload = async () => {
    try {
      const baseName = filename ? filename.replace(/\.[^/.]+$/, '').replace(/_formatted$/, '') : `document_${sessionId!.slice(0, 8)}`;
      await apiClient.downloadDocument(sessionId!, `${baseName}_formatted.docx`);
    } catch (err: any) {
      alert('Failed to download document: ' + err.message);
    }
  };

  const handleDownloadPdf = async () => {
    try {
      const baseName = filename ? filename.replace(/\.[^/.]+$/, '').replace(/_formatted$/, '') : `document_${sessionId!.slice(0, 8)}`;
      await apiClient.downloadPdf(sessionId!, `${baseName}_formatted.pdf`);
    } catch (err: any) {
      alert('Failed to download PDF: ' + err.message);
    }
  };

  const stats = [
    { label: 'Paragraphs Formatted', value: report.paragraphs_formatted, icon: Type },
    { label: 'Headings Detected', value: report.headings_detected, icon: Type },
    { label: 'Lists Fixed', value: report.lists_fixed, icon: List },
    { label: 'Tables Improved', value: report.tables_improved, icon: LayoutGrid },
  ];

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="container">
      <div style={{ maxWidth: '800px', margin: '0 auto' }}>
        <button className="btn btn-secondary" onClick={() => navigate(-1)} style={{ marginBottom: '2rem', padding: '0.5rem 1rem' }}>
          <ArrowLeft size={16} style={{ marginRight: '0.5rem' }} /> Back to Preview
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '2rem' }}>
          <div style={{ padding: '0.75rem', backgroundColor: 'var(--primary-light)', borderRadius: '12px' }}>
            <BarChart3 size={32} color="var(--primary)" />
          </div>
          <div>
            <h1 className="h1" style={{ fontSize: '2rem' }}>Formatting Summary</h1>
            <p className="text-muted">An overview of the improvements made to your document.</p>
          </div>
        </div>

        {/* Stats grid */}
        <div className="card" style={{ marginBottom: '1.5rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1.5rem' }}>
            {stats.map((stat, idx) => (
              <div key={idx} style={{ padding: '1.5rem', backgroundColor: 'var(--bg-panel)', borderRadius: 'var(--radius-md)' }}>
                <stat.icon size={24} color="var(--accent)" style={{ marginBottom: '1rem' }} />
                <div style={{ fontSize: '2rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '0.25rem' }}>
                  {stat.value}
                </div>
                <div style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>
                  {stat.label}
                </div>
              </div>
            ))}
          </div>

          <div style={{ marginTop: '2rem', paddingTop: '2rem', borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: '2rem', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <Clock size={20} color="var(--text-muted)" />
              <span className="text-muted">Processing Time:</span>
              <span style={{ fontWeight: 600 }}>{report.formatting_time_s}s</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', color: 'var(--mono-green)' }}>
              <CheckCircle size={20} />
              <span style={{ fontWeight: 600 }}>Rules + AI Classification Pass</span>
            </div>
            {totalChanges > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', color: '#7C3AED' }}>
                <Sparkles size={20} />
                <span style={{ fontWeight: 600 }}>{totalChanges} pixel-perfect fix{totalChanges !== 1 ? 'es' : ''} applied</span>
              </div>
            )}
          </div>
        </div>

        {/* Pixel-perfect changes diff section */}
        {totalChanges > 0 && (
          <div className="card" style={{ marginBottom: '1.5rem', padding: 0, overflow: 'hidden' }}>
            {/* Header — always visible */}
            <button
              onClick={() => setShowChanges(v => !v)}
              style={{
                width: '100%',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '1.25rem 1.5rem',
                background: 'linear-gradient(135deg, rgba(124,58,237,0.06), transparent)',
                border: 'none',
                cursor: 'pointer',
                borderBottom: showChanges ? '1px solid var(--border)' : 'none',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <Sparkles size={20} color="#7C3AED" />
                <span style={{ fontWeight: 600, fontSize: '1rem', color: '#7C3AED' }}>
                  Pixel-perfect Changes Made
                </span>
                <span style={{
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  backgroundColor: '#7C3AED',
                  color: 'white',
                  padding: '0.15rem 0.5rem',
                  borderRadius: '10px',
                }}>
                  {totalChanges}
                </span>
              </div>
              {showChanges ? <ChevronUp size={18} color="#7C3AED" /> : <ChevronDown size={18} color="#7C3AED" />}
            </button>

            {/* Change type summary badges */}
            {!showChanges && Object.keys(changeSummary).length > 0 && (
              <div style={{ padding: '0.75rem 1.5rem', display: 'flex', flexWrap: 'wrap', gap: '0.5rem', borderTop: '1px solid var(--border)' }}>
                {Object.entries(changeSummary).map(([label, count]) => (
                  <span key={label} style={{
                    fontSize: '0.75rem',
                    fontWeight: 500,
                    backgroundColor: 'var(--bg-panel)',
                    padding: '0.25rem 0.6rem',
                    borderRadius: '6px',
                    color: 'var(--text-main)',
                  }}>
                    {label} <strong>×{count}</strong>
                  </span>
                ))}
              </div>
            )}

            {/* Detailed change list */}
            <AnimatePresence>
              {showChanges && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  style={{ overflow: 'hidden' }}
                >
                  <div style={{ maxHeight: '400px', overflowY: 'auto', padding: '1rem 1.5rem' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8125rem' }}>
                      <thead>
                        <tr style={{ borderBottom: '1px solid var(--border)' }}>
                          <th style={{ textAlign: 'left', padding: '0.5rem 0.75rem', fontWeight: 600, color: 'var(--text-muted)', width: '25%' }}>Type</th>
                          <th style={{ textAlign: 'left', padding: '0.5rem 0.75rem', fontWeight: 600, color: 'var(--text-muted)', width: '30%' }}>Paragraph</th>
                          <th style={{ textAlign: 'left', padding: '0.5rem 0.75rem', fontWeight: 600, color: 'var(--text-muted)' }}>Before → After</th>
                        </tr>
                      </thead>
                      <tbody>
                        {changes.map((change, idx) => {
                          const style = CHANGE_TYPE_COLORS[change.change_type] || { bg: '#F9FAFB', text: '#374151', label: change.change_type };
                          return (
                            <tr key={idx} style={{ borderBottom: '1px solid var(--border)' }}>
                              <td style={{ padding: '0.6rem 0.75rem' }}>
                                <span style={{
                                  display: 'inline-block',
                                  fontSize: '0.7rem',
                                  fontWeight: 600,
                                  backgroundColor: style.bg,
                                  color: style.text,
                                  padding: '0.2rem 0.5rem',
                                  borderRadius: '4px',
                                  whiteSpace: 'nowrap',
                                }}>
                                  {style.label}
                                </span>
                              </td>
                              <td style={{ padding: '0.6rem 0.75rem', color: 'var(--text-muted)', fontStyle: 'italic', maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {change.paragraph_preview}
                              </td>
                              <td style={{ padding: '0.6rem 0.75rem', color: 'var(--text-main)' }}>
                                <span style={{ color: '#DC2626', textDecoration: 'line-through', marginRight: '0.5rem' }}>{change.old_value}</span>
                                <span style={{ color: 'var(--text-muted)', marginRight: '0.5rem' }}>→</span>
                                <span style={{ color: '#16A34A' }}>{change.new_value}</span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* Download */}
        <div style={{ display: 'flex', justifyContent: 'center', gap: '1rem' }}>
          <button className="btn btn-secondary" onClick={handleDownload} style={{ padding: '0.75rem 1.5rem' }}>
            <Download size={20} style={{ marginRight: '0.5rem' }} /> Download DOCX
          </button>
          <button className="btn btn-primary" onClick={handleDownloadPdf} style={{ padding: '0.75rem 1.5rem', backgroundColor: '#DC2626', borderColor: '#DC2626' }}>
            <Download size={20} style={{ marginRight: '0.5rem' }} /> Download PDF
          </button>
        </div>
      </div>
    </motion.div>
  );
};

export default ReportPage;
