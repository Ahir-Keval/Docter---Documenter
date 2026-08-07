import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { UploadCloud, File, AlertCircle, RefreshCw, FileText } from 'lucide-react';
import { apiClient } from '../api/client';
import { useAppStore } from '../store/session';
import { InteractiveStorytelling } from '../components/InteractiveStorytelling';

const UploadPage: React.FC = () => {
  const navigate = useNavigate();
  const setSession = useAppStore(state => state.setSession);
  
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Single file handler
  const handleSingleFile = async (file: File) => {
    if (!file.name.endsWith('.docx')) {
      setError('Only Microsoft Word (.docx) files are supported for now.');
      return;
    }
    
    setError(null);
    setIsUploading(true);
    
    try {
      const result = await apiClient.uploadDocument(file);
      setSession(result.session_id, result.filename);
      navigate('/template');
    } catch (err: any) {
      setError(err.message || 'Failed to upload document');
    } finally {
      setIsUploading(false);
    }
  };

  // Sample file handler
  const handleSampleClick = async (sampleType: string) => {
    setIsUploading(true);
    setError(null);
    try {
      const result = await apiClient.createSampleSession(sampleType);
      setSession(result.session_id, result.filename);
      navigate('/template');
    } catch (err: any) {
      setError(err.message || 'Failed to create sample document');
    } finally {
      setIsUploading(false);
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
      handleSingleFile(e.dataTransfer.files[0]);
    }
  };

  return (
    <div>
      {/* HEADER CONTROLS & SINGLE UPLOAD DROPZONE */}
      <div style={{ backgroundColor: 'var(--bg-main)', padding: '2rem 1.5rem 3rem', borderBottom: '1px solid var(--border)' }}>
        <div style={{ maxWidth: '850px', margin: '0 auto', textAlign: 'center' }}>
          
          {/* Header Title */}
          <div style={{ margin: '1rem 0 2rem 0' }}>
            <span style={{ fontSize: '0.82rem', fontWeight: 700, padding: '0.35rem 0.9rem', borderRadius: '20px', backgroundColor: 'rgba(59,130,246,0.1)', color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
              ⚡ AI-POWERED DOCUMENT STUDIO
            </span>
            <h1 className="h1" style={{ marginTop: '0.75rem', marginBottom: '0.5rem', fontSize: '2.4rem' }}>Transform your documents</h1>
            <p className="text-muted" style={{ fontSize: '1.1rem', maxWidth: '640px', margin: '0 auto' }}>
              Upload messy Word documents and convert them into publication-ready masterpieces.
            </p>
          </div>

          {/* SINGLE DROPZONE */}
          <div 
            className="card"
            style={{ 
              padding: '3.5rem 2rem', 
              borderStyle: 'dashed', 
              borderWidth: '2px',
              borderColor: isDragging ? 'var(--accent)' : 'var(--border)',
              backgroundColor: isDragging ? 'rgba(59, 130, 246, 0.05)' : 'white',
              cursor: 'pointer',
              boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.05)',
              transition: 'all 0.2s ease'
            }}
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onDrop={onDrop}
            onClick={() => fileInputRef.current?.click()}
          >
            <input 
              type="file" 
              ref={fileInputRef} 
              style={{ display: 'none' }} 
              accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  handleSingleFile(e.target.files[0]);
                }
              }}
            />
            
            <div style={{ marginBottom: '1.25rem', color: 'var(--accent)' }}>
              <UploadCloud size={60} style={{ margin: '0 auto' }} strokeWidth={1.5} />
            </div>
            
            {isUploading ? (
              <p style={{ fontSize: '1.15rem', fontWeight: 500, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
                <RefreshCw size={18} className="spin" color="var(--accent)" /> Uploading & Parsing Document...
              </p>
            ) : (
              <>
                <p style={{ fontSize: '1.2rem', fontWeight: 600, marginBottom: '0.35rem', color: 'var(--primary)' }}>
                  Click to browse or drag and drop single file
                </p>
                <p className="text-muted" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', fontSize: '0.88rem' }}>
                  <File size={15} /> Supports .docx files
                </p>
              </>
            )}
          </div>

          {/* 1-CLICK SAMPLE DEMO BUTTONS */}
          <div style={{ marginTop: '1.5rem', padding: '1rem 1.25rem', borderRadius: 'var(--radius-lg)', backgroundColor: 'var(--bg-panel)', border: '1px solid var(--border)', textAlign: 'center' }}>
            <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: '0.65rem' }}>
              ⚡ Don't have a document ready? Try a sample document in 1 click:
            </span>
            <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <button onClick={() => handleSampleClick('report')} className="btn btn-secondary" style={{ fontSize: '0.85rem', gap: '0.4rem', backgroundColor: 'white' }}>
                <FileText size={15} color="var(--accent)" /> Sample Project Report
              </button>
              <button onClick={() => handleSampleClick('proposal')} className="btn btn-secondary" style={{ fontSize: '0.85rem', gap: '0.4rem', backgroundColor: 'white' }}>
                <FileText size={15} color="#059669" /> Sample Business Proposal
              </button>
              <button onClick={() => handleSampleClick('academic')} className="btn btn-secondary" style={{ fontSize: '0.85rem', gap: '0.4rem', backgroundColor: 'white' }}>
                <FileText size={15} color="#7C3AED" /> Sample Academic Paper
              </button>
            </div>
          </div>

          {error && (
            <div style={{ marginTop: '1.25rem', color: 'var(--error)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', backgroundColor: '#FEE2E2', padding: '0.75rem', borderRadius: 'var(--radius-md)' }}>
              <AlertCircle size={20} />
              <span>{error}</span>
            </div>
          )}

        </div>
      </div>

      {/* GSAP SCROLLTRIGGER INTERACTIVE STORYTELLING PIPELINE */}
      <InteractiveStorytelling />
    </div>
  );
};

export default UploadPage;
