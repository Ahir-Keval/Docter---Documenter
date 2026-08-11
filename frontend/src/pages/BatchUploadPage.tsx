import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Files, File, AlertCircle, Sparkles, CheckCircle, RefreshCw, FolderArchive, ArrowLeft } from 'lucide-react';
import { apiClient } from '../api/client';
import { useAppStore } from '../store/session';
import { motion } from 'framer-motion';

interface BatchFileItem {
  index: number;
  session_id: string;
  filename: string;
  size: number;
  status: string;
  changes_count: number;
  error?: string | null;
}

const BatchUploadPage: React.FC = () => {
  const navigate = useNavigate();
  const setSession = useAppStore(state => state.setSession);

  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const batchInputRef = useRef<HTMLInputElement>(null);

  // Batch State
  const [batchId, setBatchId] = useState<string | null>(null);
  const [batchItems, setBatchItems] = useState<BatchFileItem[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState('Business Report');
  const [isBatchProcessing, setIsBatchProcessing] = useState(false);
  const [batchProgress, setBatchProgress] = useState({ completed: 0, total: 0 });

  const handleBatchFiles = async (files: FileList | File[]) => {
    const fileArray = Array.from(files).filter(f => f.name.endsWith('.docx'));
    if (fileArray.length === 0) {
      setError('Please select valid Microsoft Word (.docx) files.');
      return;
    }

    setError(null);
    setIsUploading(true);

    try {
      const res = await apiClient.uploadBatchFiles(fileArray);
      setBatchId(res.batch_id);
      setBatchItems(res.items);
      setBatchProgress({ completed: 0, total: res.total_files });
    } catch (err: any) {
      setError(err.message || 'Failed to upload batch files');
    } finally {
      setIsUploading(false);
    }
  };

  const handleProcessBatch = async () => {
    if (!batchId) return;
    setIsBatchProcessing(true);
    setError(null);

    try {
      // Kick off background processing (returns 202 immediately)
      await apiClient.processBatch(batchId, {
        template_name: selectedTemplate,
        strict_mode: true,
      });

      // Poll for status until completed or errored
      const poll = async () => {
        const status = await apiClient.getBatchStatus(batchId);
        const items: BatchFileItem[] = status.items || [];
        const completed = items.filter((i: BatchFileItem) => i.status === 'completed').length;
        setBatchItems(items);
        setBatchProgress({ completed, total: items.length });

        if (status.status === 'processing') {
          setTimeout(poll, 2000);
        } else {
          setIsBatchProcessing(false);
        }
      };

      setTimeout(poll, 1500);
    } catch (err: any) {
      setError(err.message || 'Failed to process batch documents');
      setIsBatchProcessing(false);
    }
  };

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };
  const onDragLeave = () => setIsDragging(false);
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleBatchFiles(e.dataTransfer.files);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="container" style={{ paddingBottom: '4rem' }}>
      <div style={{ maxWidth: '850px', margin: '0 auto' }}>
        
        {/* Back Button */}
        <button
          onClick={() => navigate('/')}
          className="btn btn-secondary"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', marginBottom: '2rem', fontSize: '0.85rem' }}
        >
          <ArrowLeft size={16} /> Back to Studio
        </button>

        {/* Title Header */}
        <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
          <span style={{ fontSize: '0.82rem', fontWeight: 700, padding: '0.35rem 0.9rem', borderRadius: '20px', backgroundColor: 'rgba(59,130,246,0.1)', color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            📁 HIGH-CONCURRENCY BATCH ENGINE
          </span>
          <h1 className="h1" style={{ marginTop: '0.75rem', marginBottom: '0.75rem', fontSize: '2.4rem' }}>
            Batch Document Processing
          </h1>
          <p className="text-muted" style={{ fontSize: '1.1rem', maxWidth: '640px', margin: '0 auto' }}>
            Upload multiple Microsoft Word (.docx) files simultaneously and export formatted documents to a single ZIP archive.
          </p>
        </div>

        {/* DROPZONE OR QUEUE LIST */}
        {!batchId ? (
          <div 
            className="card"
            style={{ 
              padding: '4rem 2rem', 
              borderStyle: 'dashed', 
              borderWidth: '2px',
              borderColor: isDragging ? 'var(--accent)' : 'var(--border)',
              backgroundColor: isDragging ? 'rgba(59, 130, 246, 0.05)' : 'white',
              cursor: 'pointer',
              textAlign: 'center',
              boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.05)',
              transition: 'all 0.2s ease'
            }}
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onDrop={onDrop}
            onClick={() => batchInputRef.current?.click()}
          >
            <input 
              type="file" 
              ref={batchInputRef} 
              style={{ display: 'none' }} 
              multiple
              accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  handleBatchFiles(e.target.files);
                }
              }}
            />
            
            <div style={{ marginBottom: '1.5rem', color: 'var(--accent)' }}>
              <Files size={64} style={{ margin: '0 auto' }} strokeWidth={1.5} />
            </div>
            
            {isUploading ? (
              <p style={{ fontSize: '1.2rem', fontWeight: 500, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
                <RefreshCw size={20} className="spin" color="var(--accent)" /> Uploading Batch Queue...
              </p>
            ) : (
              <>
                <p style={{ fontSize: '1.2rem', fontWeight: 600, marginBottom: '0.4rem', color: 'var(--primary)' }}>
                  Click to browse or drag and drop multiple .docx files
                </p>
                <p className="text-muted" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', fontSize: '0.9rem' }}>
                  <Files size={15} /> Select 2–50+ documents for automated batch formatting
                </p>
              </>
            )}
          </div>
        ) : (
          <div className="card" style={{ padding: '2rem' }}>
            
            {/* Batch Control Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.2rem' }}>Batch Queue ({batchItems.length} Files)</h3>
                <p className="text-muted" style={{ fontSize: '0.88rem', margin: 0 }}>All files will be formatted with consistent styling rules.</p>
              </div>

              <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <select
                  value={selectedTemplate}
                  onChange={(e) => setSelectedTemplate(e.target.value)}
                  style={{ padding: '0.5rem 0.85rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)', fontSize: '0.9rem', backgroundColor: 'var(--bg-main)' }}
                >
                  <option value="Native">Native (Keep Each Document's Style)</option>
                  <option value="Business Report">Business Report (Corporate Navy)</option>
                  <option value="APA 7th Edition">APA 7th Edition (Academic)</option>
                  <option value="IEEE Style">IEEE Style (Engineering)</option>
                  <option value="Academic Paper">Academic Paper (Times New Roman)</option>
                </select>

                <button
                  className="btn btn-primary"
                  disabled={isBatchProcessing}
                  onClick={handleProcessBatch}
                  style={{ gap: '0.5rem' }}
                >
                  {isBatchProcessing ? (
                    <>
                      <RefreshCw size={16} className="spin" /> Processing Batch...
                    </>
                  ) : (
                    <>
                      <Sparkles size={16} /> Format All {batchItems.length} Documents
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Queue File Items */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.75rem' }}>
              {batchItems.map((item) => (
                <div 
                  key={item.session_id} 
                  style={{ 
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', 
                    flexWrap: 'wrap', gap: '0.5rem',
                    padding: '0.85rem 1.1rem', borderRadius: 'var(--radius-md)', 
                    backgroundColor: 'var(--bg-panel)', border: '1px solid var(--border)' 
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <File size={20} color="var(--accent)" />
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>{item.filename}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{(item.size / 1024).toFixed(1)} KB</div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    {item.status === 'completed' && (
                      <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', color: '#047857', fontSize: '0.85rem', fontWeight: 600, backgroundColor: '#D1FAE5', padding: '0.25rem 0.65rem', borderRadius: '4px' }}>
                        <CheckCircle size={14} /> Completed ({item.changes_count} changes)
                      </span>
                    )}
                    {item.status === 'processing' && (
                      <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', color: 'var(--accent)', fontSize: '0.85rem', fontWeight: 600 }}>
                        <RefreshCw size={14} className="spin" /> Formatting...
                      </span>
                    )}
                    {item.status === 'ready' && (
                      <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem', fontWeight: 500 }}>Ready</span>
                    )}

                    <button
                      onClick={() => {
                        setSession(item.session_id, item.filename);
                        navigate('/preview');
                      }}
                      className="btn btn-secondary"
                      style={{ padding: '0.35rem 0.75rem', fontSize: '0.82rem' }}
                    >
                      Preview
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Footer ZIP Action */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border)', paddingTop: '1.25rem', flexWrap: 'wrap', gap: '1rem' }}>
              <button 
                onClick={() => { setBatchId(null); setBatchItems([]); }} 
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '0.88rem' }}
              >
                ← Upload different batch
              </button>

              {batchProgress.completed > 0 && (
                <button
                  onClick={() => apiClient.downloadFile(apiClient.getBatchZipDownloadUrl(batchId), `batch_${batchId.slice(0, 8)}.zip`).catch((err) => alert('Download failed: ' + err.message))}
                  className="btn btn-primary"
                  style={{ gap: '0.5rem', backgroundColor: '#059669', borderColor: '#059669', cursor: 'pointer' }}
                >
                  <FolderArchive size={18} /> Download All Formatted (.ZIP)
                </button>
              )}
            </div>

          </div>
        )}

        {error && (
          <div style={{ marginTop: '1.5rem', color: 'var(--error)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', backgroundColor: '#FEE2E2', padding: '0.75rem', borderRadius: 'var(--radius-md)' }}>
            <AlertCircle size={20} />
            <span>{error}</span>
          </div>
        )}

      </div>
    </motion.div>
  );
};

export default BatchUploadPage;
