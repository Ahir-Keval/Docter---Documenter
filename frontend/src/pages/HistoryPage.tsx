import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { File, Download, Trash2, Eye, RefreshCw, AlertCircle, Clock, FolderArchive, Layers, Hourglass } from 'lucide-react';
import { apiClient } from '../api/client';
import { useAppStore } from '../store/session';
import { motion } from 'framer-motion';

interface DocumentRecord {
  id: number;
  session_id: string;
  filename: string;
  file_size: number;
  template_name: string;
  total_changes: number;
  status: string;
  created_at: string;
}

interface BatchRecord {
  id: number;
  batch_id: string;
  total_files: number;
  completed_count: number;
  status: string;
  created_at: string;
}

const HistoryPage: React.FC = () => {
  const navigate = useNavigate();
  const setSession = useAppStore(state => state.setSession);

  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [batches, setBatches] = useState<BatchRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'documents' | 'batches'>('documents');

  // Multi-selection state
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>([]);
  const [isDownloadingSelected, setIsDownloadingSelected] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{ type: 'document' | 'batch'; count: number } | null>(null);

  const fetchHistory = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.getHistory();
      setDocuments(data.documents || []);
      setBatches(data.batches || []);
      setSelectedDocIds([]);
      setSelectedBatchIds([]);
    } catch (err: any) {
      setError(err.message || 'Failed to load document history');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, []);

  const [deleteTarget, setDeleteTarget] = useState<{ type: 'document' | 'batch'; id: string; name: string } | null>(null);

  const confirmAndDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiClient.deleteHistory(deleteTarget.type, deleteTarget.id);
      fetchHistory();
    } catch (err: any) {
      alert('Failed to delete record: ' + err.message);
    } finally {
      setDeleteTarget(null);
    }
  };

  // Selection toggle handlers
  const toggleSelectDoc = (sessionId: string) => {
    setSelectedDocIds(prev =>
      prev.includes(sessionId) ? prev.filter(id => id !== sessionId) : [...prev, sessionId]
    );
  };

  const toggleSelectAllDocs = () => {
    if (selectedDocIds.length === documents.length) {
      setSelectedDocIds([]);
    } else {
      setSelectedDocIds(documents.map(d => d.session_id));
    }
  };

  const toggleSelectBatch = (batchId: string) => {
    setSelectedBatchIds(prev =>
      prev.includes(batchId) ? prev.filter(id => id !== batchId) : [...prev, batchId]
    );
  };

  const toggleSelectAllBatches = () => {
    if (selectedBatchIds.length === batches.length) {
      setSelectedBatchIds([]);
    } else {
      setSelectedBatchIds(batches.map(b => b.batch_id));
    }
  };

  // Bulk operations
  const handleDownloadSelectedDocs = async (format: 'docx' | 'pdf' = 'docx') => {
    if (selectedDocIds.length === 0) return;
    setIsDownloadingSelected(true);
    try {
      for (const sessionId of selectedDocIds) {
        const doc = documents.find(d => d.session_id === sessionId);
        if (!doc) continue;
        const baseName = doc.filename ? doc.filename.replace(/\.[^/.]+$/, '').replace(/_formatted$/, '') : `document_${sessionId.slice(0, 8)}`;
        if (format === 'pdf') {
          await apiClient.downloadPdf(sessionId, `${baseName}_formatted.pdf`);
        } else {
          await apiClient.downloadDocument(sessionId, `${baseName}_formatted.docx`);
        }
        await new Promise(r => setTimeout(r, 350));
      }
    } catch (err: any) {
      alert('Failed to download selected documents: ' + err.message);
    } finally {
      setIsDownloadingSelected(false);
    }
  };

  const handleDeleteSelectedDocs = () => {
    if (selectedDocIds.length === 0) return;
    setConfirmDelete({ type: 'document', count: selectedDocIds.length });
  };

  const handleDownloadSelectedBatches = async () => {
    if (selectedBatchIds.length === 0) return;
    setIsDownloadingSelected(true);
    try {
      for (const batchId of selectedBatchIds) {
        const url = apiClient.getBatchZipDownloadUrl(batchId);
        await apiClient.downloadFile(url, `batch_${batchId.slice(0, 8)}.zip`);
        await new Promise(r => setTimeout(r, 350));
      }
    } catch (err: any) {
      alert('Failed to download selected batches: ' + err.message);
    } finally {
      setIsDownloadingSelected(false);
    }
  };

  const handleDeleteSelectedBatches = () => {
    if (selectedBatchIds.length === 0) return;
    setConfirmDelete({ type: 'batch', count: selectedBatchIds.length });
  };

  const executeConfirmedDelete = async () => {
    if (!confirmDelete) return;
    const { type } = confirmDelete;
    setConfirmDelete(null);
    try {
      if (type === 'document') {
        await Promise.all(selectedDocIds.map(sessionId => apiClient.deleteHistory('document', sessionId)));
        setSelectedDocIds([]);
      } else {
        await Promise.all(selectedBatchIds.map(batchId => apiClient.deleteHistory('batch', batchId)));
        setSelectedBatchIds([]);
      }
      fetchHistory();
    } catch (err: any) {
      alert(`Failed to delete selected ${type}(s): ` + err.message);
    }
  };

  const formatDate = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return dateStr;
    }
  };

  const getDaysRemaining = (createdDateStr: string) => {
    try {
      const created = new Date(createdDateStr);
      const expires = new Date(created.getTime() + 7 * 24 * 60 * 60 * 1000);
      const now = new Date();
      const diffMs = expires.getTime() - now.getTime();
      const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
      if (diffDays <= 0) return 'Expires soon';
      if (diffDays === 1) return 'Expires in 1 day';
      return `Expires in ${diffDays} days`;
    } catch {
      return '7-day retention';
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="container" style={{ padding: '2rem 1rem', maxWidth: '1000px' }}>
      
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 className="h1" style={{ margin: 0, fontSize: '1.8rem', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            📜 My Document Library
          </h1>
          <p className="text-muted" style={{ margin: '0.25rem 0 0 0', fontSize: '0.95rem' }}>
            All your uploaded, formatted single documents and batch processing sessions are saved here.
          </p>
        </div>

        <button 
          className="btn btn-secondary" 
          onClick={fetchHistory}
          style={{ gap: '0.4rem', fontSize: '0.85rem' }}
        >
          <RefreshCw size={14} className={loading ? "spin" : ""} /> Refresh Library
        </button>
      </div>

      {/* 7-Day Storage Expiration Banner */}
      <div 
        style={{ 
          padding: '0.85rem 1.25rem', borderRadius: 'var(--radius-md)', 
          backgroundColor: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.3)',
          display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.75rem',
          fontSize: '0.9rem', color: '#92400E'
        }}
      >
        <Hourglass size={20} color="#D97706" style={{ flexShrink: 0 }} />
        <div>
          <strong>Free Tier Auto-Expiration Notice:</strong> Documents & batch sessions are automatically purged after <strong>7 days</strong>. 
          <span style={{ opacity: 0.85, marginLeft: '0.4rem' }}>(Pro subscriptions coming soon to extend retention to 1–3 months).</span>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div style={{ display: 'flex', gap: '1rem', borderBottom: '2px solid var(--border)', marginBottom: '1.5rem' }}>
        <button
          onClick={() => setActiveTab('documents')}
          style={{
            padding: '0.6rem 1rem', border: 'none', background: 'none', cursor: 'pointer',
            fontSize: '1rem', fontWeight: 600,
            color: activeTab === 'documents' ? 'var(--accent)' : 'var(--text-muted)',
            borderBottom: activeTab === 'documents' ? '3px solid var(--accent)' : '3px solid transparent',
            marginBottom: '-2px', transition: 'all 0.15s ease'
          }}
        >
          📄 Single Documents ({documents.length})
        </button>

        <button
          onClick={() => setActiveTab('batches')}
          style={{
            padding: '0.6rem 1rem', border: 'none', background: 'none', cursor: 'pointer',
            fontSize: '1rem', fontWeight: 600,
            color: activeTab === 'batches' ? 'var(--accent)' : 'var(--text-muted)',
            borderBottom: activeTab === 'batches' ? '3px solid var(--accent)' : '3px solid transparent',
            marginBottom: '-2px', transition: 'all 0.15s ease'
          }}
        >
          📁 Batch Operations ({batches.length})
        </button>
      </div>

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {[1, 2, 3].map((i) => (
            <div key={i} className="card card-static" style={{ padding: '1.25rem 1.5rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
              <div style={{ width: 48, height: 48, borderRadius: 'var(--radius-md)', background: 'var(--bg-panel)', animation: 'pulse 1.5s ease-in-out infinite' }} />
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <div style={{ height: 16, width: '40%', borderRadius: 4, background: 'var(--bg-panel)', animation: 'pulse 1.5s ease-in-out infinite' }} />
                <div style={{ height: 12, width: '25%', borderRadius: 4, background: 'var(--bg-panel)', animation: 'pulse 1.5s ease-in-out infinite 0.2s' }} />
              </div>
              <div style={{ height: 32, width: 80, borderRadius: 'var(--radius-md)', background: 'var(--bg-panel)', animation: 'pulse 1.5s ease-in-out infinite 0.4s' }} />
            </div>
          ))}
        </div>
      ) : error ? (
        <div style={{ color: 'var(--error)', backgroundColor: '#FEE2E2', padding: '1rem', borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <AlertCircle size={20} />
          <span>{error}</span>
        </div>
      ) : (
        <>
          {/* TAB 1: SINGLE DOCUMENTS */}
          {activeTab === 'documents' && (
            documents.length === 0 ? (
              <div className="card card-static" style={{ padding: '3rem', textAlign: 'center' }}>
                <File size={48} color="var(--text-muted)" style={{ margin: '0 auto 1rem', opacity: 0.5 }} />
                <h3>No documents in history yet</h3>
                <p className="text-muted">Upload a document on the home page to begin formatting.</p>
                <button className="btn btn-primary" onClick={() => navigate('/')} style={{ marginTop: '1rem' }}>
                  Upload a Document
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                
                {/* Multi-Select Action Bar */}
                <div 
                  style={{ 
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', 
                    padding: '0.75rem 1.25rem', backgroundColor: 'var(--bg-panel)', 
                    borderRadius: 'var(--radius-md)', border: '1px solid var(--border)', 
                    flexWrap: 'wrap', gap: '0.75rem' 
                  }}
                >
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', cursor: 'pointer', fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-main)' }}>
                    <input 
                      type="checkbox" 
                      checked={documents.length > 0 && selectedDocIds.length === documents.length} 
                      onChange={toggleSelectAllDocs} 
                      style={{ width: '18px', height: '18px', cursor: 'pointer', accentColor: 'var(--accent)' }}
                    />
                    Select All ({documents.length})
                  </label>

                  {selectedDocIds.length > 0 && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--accent)', backgroundColor: 'rgba(59, 130, 246, 0.1)', padding: '0.25rem 0.65rem', borderRadius: '4px' }}>
                        {selectedDocIds.length} Selected
                      </span>

                      <button
                        className="btn btn-secondary"
                        onClick={() => handleDownloadSelectedDocs('docx')}
                        disabled={isDownloadingSelected}
                        style={{ padding: '0.35rem 0.75rem', fontSize: '0.83rem', gap: '0.3rem', cursor: 'pointer' }}
                      >
                        <Download size={14} /> DOCX ({selectedDocIds.length})
                      </button>

                      <button
                        className="btn btn-secondary"
                        onClick={() => handleDownloadSelectedDocs('pdf')}
                        disabled={isDownloadingSelected}
                        style={{ padding: '0.35rem 0.75rem', fontSize: '0.83rem', gap: '0.3rem', cursor: 'pointer' }}
                      >
                        <Download size={14} /> PDF ({selectedDocIds.length})
                      </button>

                      <button
                        className="btn btn-primary"
                        onClick={handleDeleteSelectedDocs}
                        style={{ padding: '0.35rem 0.75rem', fontSize: '0.83rem', gap: '0.3rem', backgroundColor: '#DC2626', borderColor: '#DC2626', cursor: 'pointer' }}
                      >
                        <Trash2 size={14} /> Delete Selected ({selectedDocIds.length})
                      </button>
                    </div>
                  )}
                </div>

                {documents.map((doc) => (
                  <div 
                    key={doc.session_id} 
                    className="card card-static"
                    style={{ 
                      padding: '1.25rem 1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      flexWrap: 'wrap', gap: '1rem',
                      borderColor: selectedDocIds.includes(doc.session_id) ? 'var(--accent)' : undefined,
                      backgroundColor: selectedDocIds.includes(doc.session_id) ? 'rgba(59, 130, 246, 0.02)' : undefined
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', minWidth: '240px' }}>
                      <input 
                        type="checkbox" 
                        checked={selectedDocIds.includes(doc.session_id)} 
                        onChange={() => toggleSelectDoc(doc.session_id)} 
                        style={{ width: '18px', height: '18px', cursor: 'pointer', accentColor: 'var(--accent)' }} 
                      />

                      <div style={{ padding: '0.75rem', borderRadius: 'var(--radius-md)', backgroundColor: 'rgba(59, 130, 246, 0.1)', color: 'var(--accent)' }}>
                        <File size={24} />
                      </div>
                      <div>
                        <h4 style={{ margin: 0, fontSize: '1rem' }}>{doc.filename}</h4>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginTop: '0.25rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                          <span style={{ display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                            <Clock size={12} /> {formatDate(doc.created_at)}
                          </span>
                          <span>•</span>
                          <span>{(doc.file_size / 1024).toFixed(1)} KB</span>
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                      {/* Expiration Countdown Badge */}
                      <span style={{ fontSize: '0.78rem', padding: '0.2rem 0.55rem', borderRadius: '4px', backgroundColor: '#FEF3C7', color: '#B45309', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                        <Hourglass size={12} /> {getDaysRemaining(doc.created_at)}
                      </span>

                      {/* Badges */}
                      <span style={{ fontSize: '0.8rem', padding: '0.2rem 0.6rem', borderRadius: '4px', backgroundColor: 'var(--bg-panel)', border: '1px solid var(--border)', fontWeight: 600 }}>
                        {doc.template_name}
                      </span>

                      {doc.total_changes > 0 && (
                        <span style={{ fontSize: '0.8rem', padding: '0.2rem 0.6rem', borderRadius: '4px', backgroundColor: '#D1FAE5', color: '#047857', fontWeight: 600 }}>
                          {doc.total_changes} changes
                        </span>
                      )}

                      {/* Action Buttons */}
                      <button
                        className="btn btn-primary"
                        onClick={() => {
                          setSession(doc.session_id, doc.filename);
                          navigate('/preview');
                        }}
                        style={{ padding: '0.4rem 0.75rem', fontSize: '0.85rem', gap: '0.3rem' }}
                      >
                        <Eye size={15} /> Preview & Edit
                      </button>

                      <button
                        onClick={() => {
                          const baseName = doc.filename ? doc.filename.replace(/\.[^/.]+$/, '').replace(/_formatted$/, '') : `document_${doc.session_id.slice(0, 8)}`;
                          apiClient.downloadDocument(doc.session_id, `${baseName}_formatted.docx`).catch((err) => alert('Download failed: ' + err.message));
                        }}
                        className="btn btn-secondary"
                        style={{ padding: '0.4rem 0.75rem', fontSize: '0.85rem', gap: '0.3rem', cursor: 'pointer' }}
                      >
                        <Download size={15} /> DOCX
                      </button>

                      <button
                        onClick={() => {
                          const baseName = doc.filename ? doc.filename.replace(/\.[^/.]+$/, '').replace(/_formatted$/, '') : `document_${doc.session_id.slice(0, 8)}`;
                          apiClient.downloadPdf(doc.session_id, `${baseName}_formatted.pdf`).catch((err) => alert('Download failed: ' + err.message));
                        }}
                        className="btn btn-secondary"
                        style={{ padding: '0.4rem 0.75rem', fontSize: '0.85rem', gap: '0.3rem', cursor: 'pointer' }}
                      >
                        <Download size={15} /> PDF
                      </button>

                      <button
                        onClick={() => setDeleteTarget({ type: 'document', id: doc.session_id, name: doc.filename })}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--error)', padding: '0.4rem' }}
                        title="Delete Document"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )
          )}

          {/* TAB 2: BATCH OPERATIONS */}
          {activeTab === 'batches' && (
            batches.length === 0 ? (
              <div className="card card-static" style={{ padding: '3rem', textAlign: 'center' }}>
                <Layers size={48} color="var(--text-muted)" style={{ margin: '0 auto 1rem', opacity: 0.5 }} />
                <h3>No batch sessions in history</h3>
                <p className="text-muted">Use Batch Mode on the upload page to format multiple files together.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                
                {/* Batch Multi-Select Bar */}
                <div 
                  style={{ 
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', 
                    padding: '0.75rem 1.25rem', backgroundColor: 'var(--bg-panel)', 
                    borderRadius: 'var(--radius-md)', border: '1px solid var(--border)', 
                    flexWrap: 'wrap', gap: '0.75rem' 
                  }}
                >
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', cursor: 'pointer', fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-main)' }}>
                    <input 
                      type="checkbox" 
                      checked={batches.length > 0 && selectedBatchIds.length === batches.length} 
                      onChange={toggleSelectAllBatches} 
                      style={{ width: '18px', height: '18px', cursor: 'pointer', accentColor: 'var(--accent)' }}
                    />
                    Select All ({batches.length})
                  </label>

                  {selectedBatchIds.length > 0 && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--accent)', backgroundColor: 'rgba(59, 130, 246, 0.1)', padding: '0.25rem 0.65rem', borderRadius: '4px' }}>
                        {selectedBatchIds.length} Selected
                      </span>

                      <button
                        className="btn btn-secondary"
                        onClick={handleDownloadSelectedBatches}
                        disabled={isDownloadingSelected}
                        style={{ padding: '0.35rem 0.75rem', fontSize: '0.83rem', gap: '0.3rem', cursor: 'pointer' }}
                      >
                        <FolderArchive size={14} /> Download Selected ZIPs ({selectedBatchIds.length})
                      </button>

                      <button
                        className="btn btn-primary"
                        onClick={handleDeleteSelectedBatches}
                        style={{ padding: '0.35rem 0.75rem', fontSize: '0.83rem', gap: '0.3rem', backgroundColor: '#DC2626', borderColor: '#DC2626', cursor: 'pointer' }}
                      >
                        <Trash2 size={14} /> Delete Selected ({selectedBatchIds.length})
                      </button>
                    </div>
                  )}
                </div>

                {batches.map((b) => (
                  <div 
                    key={b.batch_id} 
                    className="card card-static"
                    style={{ 
                      padding: '1.25rem 1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      flexWrap: 'wrap', gap: '1rem',
                      borderColor: selectedBatchIds.includes(b.batch_id) ? 'var(--accent)' : undefined,
                      backgroundColor: selectedBatchIds.includes(b.batch_id) ? 'rgba(59, 130, 246, 0.02)' : undefined
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                      <input 
                        type="checkbox" 
                        checked={selectedBatchIds.includes(b.batch_id)} 
                        onChange={() => toggleSelectBatch(b.batch_id)} 
                        style={{ width: '18px', height: '18px', cursor: 'pointer', accentColor: 'var(--accent)' }} 
                      />

                      <div style={{ padding: '0.75rem', borderRadius: 'var(--radius-md)', backgroundColor: 'rgba(16, 185, 129, 0.1)', color: '#059669' }}>
                        <FolderArchive size={24} />
                      </div>
                      <div>
                        <h4 style={{ margin: 0, fontSize: '1rem' }}>Batch ({b.total_files} Documents)</h4>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginTop: '0.25rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                          <span style={{ display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                            <Clock size={12} /> {formatDate(b.created_at)}
                          </span>
                          <span>•</span>
                          <span>Batch ID: {b.batch_id.slice(0, 8)}</span>
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                      {/* Expiration Countdown Badge */}
                      <span style={{ fontSize: '0.78rem', padding: '0.2rem 0.55rem', borderRadius: '4px', backgroundColor: '#FEF3C7', color: '#B45309', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                        <Hourglass size={12} /> {getDaysRemaining(b.created_at)}
                      </span>

                      <span style={{ fontSize: '0.85rem', padding: '0.25rem 0.65rem', borderRadius: '4px', backgroundColor: '#D1FAE5', color: '#047857', fontWeight: 600 }}>
                        {b.completed_count} / {b.total_files} Formatted
                      </span>

                      <button
                        onClick={() => apiClient.downloadFile(apiClient.getBatchZipDownloadUrl(b.batch_id), `batch_${b.batch_id.slice(0, 8)}.zip`).catch((err) => alert('Download failed: ' + err.message))}
                        className="btn btn-primary"
                        style={{ padding: '0.4rem 0.85rem', fontSize: '0.85rem', gap: '0.4rem', backgroundColor: '#059669', borderColor: '#059669', cursor: 'pointer' }}
                      >
                        <FolderArchive size={16} /> Download .ZIP
                      </button>

                      <button
                        onClick={() => setDeleteTarget({ type: 'batch', id: b.batch_id, name: `Batch (${b.total_files} files)` })}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--error)', padding: '0.4rem' }}
                        title="Delete Batch"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )
          )}
        </>
      )}

      {/* Confirmation Delete Modal */}
      {deleteTarget && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1000,
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem'
        }}>
          <div className="card card-static" style={{ maxWidth: '420px', width: '100%', padding: '1.75rem', textAlign: 'center' }}>
            <div style={{ width: '48px', height: '48px', borderRadius: '50%', backgroundColor: '#FEE2E2', color: '#DC2626', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem' }}>
              <Trash2 size={24} />
            </div>
            <h3 style={{ margin: '0 0 0.5rem 0' }}>Delete {deleteTarget.type === 'batch' ? 'Batch Collection' : 'Document'}?</h3>
            <p className="text-muted" style={{ fontSize: '0.9rem', marginBottom: '1.5rem' }}>
              Are you sure you want to delete <strong>"{deleteTarget.name}"</strong>? This will permanently remove the file and formatting history.
            </p>
            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center' }}>
              <button className="btn btn-secondary" onClick={() => setDeleteTarget(null)} style={{ flex: 1 }}>
                Cancel
              </button>
              <button className="btn btn-primary" onClick={confirmAndDelete} style={{ flex: 1, backgroundColor: '#DC2626', borderColor: '#DC2626' }}>
                Yes, Delete
              </button>
            </div>
          </div>
        </div>
      )}
      {confirmDelete && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.45)',
            backdropFilter: 'blur(3px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
          onClick={() => setConfirmDelete(null)}
        >
          <div
            className="card card-static"
            style={{ maxWidth: '400px', width: '100%', padding: '1.5rem' }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="h3" style={{ margin: '0 0 0.5rem' }}>Confirm Delete</h3>
            <p className="text-muted" style={{ margin: '0 0 1.25rem', fontSize: '0.9rem' }}>
              Are you sure you want to delete {confirmDelete.count} selected {confirmDelete.type}(s)? This action cannot be undone.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button className="btn btn-secondary" onClick={() => setConfirmDelete(null)}>Cancel</button>
              <button
                className="btn"
                style={{ backgroundColor: '#DC2626', color: '#FFFFFF', border: 'none' }}
                onClick={executeConfirmedDelete}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
};

export default HistoryPage;
