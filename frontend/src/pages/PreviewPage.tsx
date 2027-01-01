import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { useAppStore } from '../store/session';
import { apiClient } from '../api/client';
import { Download, ChevronLeft, ChevronRight, FileBarChart2, Maximize2, X, Columns, Sparkles, FileText, Palette, Check, RefreshCw, MessageSquare, Layout, ChevronDown } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChatDrawer } from '../components/ChatDrawer';
import '../components/PreviewPage.css';

type ViewMode = 'split' | 'formatted' | 'original';

const STANDARD_DOC_COLORS = [
  { name: 'Classic Charcoal / Black', hex: '111827', bg: '#111827' },
  { name: 'Executive Navy', hex: '1E3A8A', bg: '#1E3A8A' },
  { name: 'Steel Blue', hex: '0284C7', bg: '#0284C7' },
  { name: 'Forest Green', hex: '065F46', bg: '#065F46' },
  { name: 'Burgundy Wine', hex: '881337', bg: '#881337' },
  { name: 'Deep Slate', hex: '334155', bg: '#334155' },
];

const PreviewPage: React.FC = () => {
  const navigate = useNavigate();
  const { sessionId, filename, documentModel, currentUser } = useAppStore();
  const [page, setPage] = useState(1);
  const [viewMode, setViewMode] = useState<ViewMode>('split');

  const docStats = useMemo(() => {
    if (!documentModel?.elements) return null;
    const elements = documentModel.elements;
    const wordCount = elements
      .filter((el: any) => el.role === 'body' || el.role === 'heading' || el.role === 'title' || el.role === 'list_item')
      .reduce((acc: number, el: any) => acc + (el.text || '').split(/\s+/).filter(Boolean).length, 0);
    const headings = elements.filter((el: any) => el.role === 'heading' || el.role === 'title').length;
    const tables = elements.filter((el: any) => el.role === 'table').length;
    const lists = elements.filter((el: any) => el.role === 'list_item').length;
    const paragraphs = elements.filter((el: any) => el.role === 'body').length;
    const readingMinutes = Math.max(1, Math.round(wordCount / 200));
    return { wordCount, headings, tables, lists, paragraphs, readingMinutes };
  }, [documentModel]);
  
  const [formattedSrc, setFormattedSrc] = useState<string | null>(null);
  const [originalSrc, setOriginalSrc] = useState<string | null>(null);
  const [loadingFormatted, setLoadingFormatted] = useState(true);
  const [loadingOriginal, setLoadingOriginal] = useState(true);
  const [errorFormatted, setErrorFormatted] = useState<string | null>(null);
  const [errorOriginal, setErrorOriginal] = useState<string | null>(null);
  
  const [formattedTotalPages, setFormattedTotalPages] = useState(1);
  const [originalTotalPages, setOriginalTotalPages] = useState(1);
  const [maxPages, setMaxPages] = useState(1);

  const [formattedSvgHtml, setFormattedSvgHtml] = useState<string | null>(null);
  const [originalSvgHtml, setOriginalSvgHtml] = useState<string | null>(null);



  // Full Page Lightbox Modal State
  const [modalImage, setModalImage] = useState<{ src: string; title: string } | null>(null);

  // Live Customizer Drawer State
  const [showCustomizer, setShowCustomizer] = useState(false);
  const [customizing, setCustomizing] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isDownloadOpen, setIsDownloadOpen] = useState(false);
  const [downloadingType, setDownloadingType] = useState<'docx' | 'pdf' | null>(null);
  const [loginPromptType, setLoginPromptType] = useState<'docx' | 'pdf' | null>(null);

  // Option 1: AI Tone & Clarity Rewriter State
  const [showRewriterModal, setShowRewriterModal] = useState(false);
  const [rewriteMode, setRewriteMode] = useState<'executive' | 'simplify' | 'shorten' | 'grammar'>('executive');
  const [isRewriting, setIsRewriting] = useState(false);

  // Toast notification state
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);
  const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };



  // Option 4: Page Break & Layout Inspector State
  const [showLayoutModal, setShowLayoutModal] = useState(false);
  const [layoutData, setLayoutData] = useState<{ total_paragraphs: number; heading_count: number; headings_without_keep_with_next: number; orphan_line_risks: number; estimated_pages: number } | null>(null);
  const [inspectingLayout, setInspectingLayout] = useState(false);
  const [fixingLayout, setFixingLayout] = useState(false);

  const handleWholeDocumentRewrite = async () => {
    if (!sessionId) return;
    setIsRewriting(true);
    try {
      const res = await apiClient.rewriteWholeDocument(sessionId, rewriteMode);
      fetchFormatted();
      setShowRewriterModal(false);
      showToast(`✅ ${res.message}`, 'success');
    } catch (err: any) {
      showToast('Failed to rewrite document: ' + err.message, 'error');
    } finally {
      setIsRewriting(false);
    }
  };

  const handleOpenLayoutInspector = async () => {
    if (!sessionId) return;
    setShowLayoutModal(true);
    setInspectingLayout(true);
    try {
      const data = await apiClient.inspectLayout(sessionId);
      setLayoutData(data);
    } catch (err: any) {
      showToast('Failed to inspect layout: ' + err.message, 'error');
    } finally {
      setInspectingLayout(false);
    }
  };

  const handleFixLayoutBreaks = async () => {
    if (!sessionId) return;
    setFixingLayout(true);
    try {
      await apiClient.fixLayoutBreaks(sessionId);
      fetchFormatted();
      const updatedData = await apiClient.inspectLayout(sessionId);
      setLayoutData(updatedData);
      showToast('✅ Fixed all heading page breaks & widow controls!', 'success');
    } catch (err: any) {
      showToast('Failed to fix layout breaks: ' + err.message, 'error');
    } finally {
      setFixingLayout(false);
    }
  };

  // Style Controls
  const [fontFamily, setFontFamily] = useState('Calibri');
  const [bodyFontSizePt, setBodyFontSizePt] = useState(11.0);
  const [h1SizePt, setH1SizePt] = useState(16.0);
  const [h2SizePt, setH2SizePt] = useState(13.0);
  const [lineSpacing, setLineSpacing] = useState(1.15);
  const [marginInches, setMarginInches] = useState(1.0);
  const [accentColor, setAccentColor] = useState('111827');
  const [autoNumberHeadings, setAutoNumberHeadings] = useState(false);
  const [addToc, setAddToc] = useState(false);

  // Fetch actual document style snapshot to seed the customizer with real values
  const fetchStyleSnapshot = async () => {
    if (!sessionId) return;
    try {
      const res = await apiClient.getStyleSnapshot(sessionId);
      if (res && res.snapshot) {
        const s = res.snapshot;
        if (s.font_family) setFontFamily(s.font_family);
        if (s.body_font_size_pt) setBodyFontSizePt(s.body_font_size_pt);
        if (s.h1_size_pt) setH1SizePt(s.h1_size_pt);
        if (s.h2_size_pt) setH2SizePt(s.h2_size_pt);
        if (s.line_spacing) setLineSpacing(s.line_spacing);
        if (s.margin_inches) setMarginInches(s.margin_inches);
        if (s.accent_color) setAccentColor(s.accent_color.replace('#', ''));
        if (s.auto_number_headings !== undefined) setAutoNumberHeadings(Boolean(s.auto_number_headings));
        if (s.add_toc !== undefined) setAddToc(Boolean(s.add_toc));
      }
    } catch (err) {
      console.warn('Failed to fetch document style snapshot:', err);
    }
  };

  useEffect(() => {
    fetchStyleSnapshot();
  }, [sessionId]);

  // Fetch formatted preview (clamped to available pages)
  const fetchFormatted = async () => {
    if (!sessionId) return;
    setLoadingFormatted(true);
    setErrorFormatted(null);
    try {
      const targetPage = Math.min(page, formattedTotalPages);
      const res = await apiClient.getPreview(sessionId, targetPage, 'formatted');
      const rawImg = res.image_base64 || res.image_data || '';
      if (res.format === 'svg') {
        setFormattedSvgHtml(rawImg);
        setFormattedSrc(null);
      } else {
        setFormattedSvgHtml(null);
        setFormattedSrc(`data:image/png;base64,${rawImg}`);
      }
      if (res.total_pages) setFormattedTotalPages(res.total_pages);
      if (res.formatted_total_pages) setFormattedTotalPages(res.formatted_total_pages);
      if (res.original_total_pages) setOriginalTotalPages(res.original_total_pages);
      if (res.max_total_pages) setMaxPages(res.max_total_pages);
    } catch (err: any) {
      setErrorFormatted(err.message || 'Failed to load formatted preview');
    } finally {
      setLoadingFormatted(false);
    }
  };

  useEffect(() => {
    fetchFormatted();
  }, [sessionId, page]);

  // Fetch original preview
  useEffect(() => {
    if (!sessionId) return;
    if (viewMode === 'formatted') return;

    let isMounted = true;
    const fetchOriginal = async () => {
      setLoadingOriginal(true);
      setErrorOriginal(null);
      try {
        const targetPage = Math.min(page, originalTotalPages);
        const res = await apiClient.getPreview(sessionId, targetPage, 'original');
        if (isMounted) {
          const rawImg = res.image_base64 || res.image_data || '';
          if (res.format === 'svg') {
            setOriginalSvgHtml(rawImg);
            setOriginalSrc(null);
          } else {
            setOriginalSvgHtml(null);
            setOriginalSrc(`data:image/png;base64,${rawImg}`);
          }
          if (res.total_pages) setOriginalTotalPages(res.total_pages);
          if (res.formatted_total_pages) setFormattedTotalPages(res.formatted_total_pages);
          if (res.original_total_pages) setOriginalTotalPages(res.original_total_pages);
          if (res.max_total_pages) setMaxPages(res.max_total_pages);
        }
      } catch (err: any) {
        if (isMounted) {
          setErrorOriginal(err.message || 'Failed to load original preview');
        }
      } finally {
        if (isMounted) setLoadingOriginal(false);
      }
    };

    fetchOriginal();
    return () => { isMounted = false; };
  }, [sessionId, page, viewMode]);

  // MANUAL STYLING: Apply changes when user clicks the button
  const handleApplyChanges = async () => {
    if (!sessionId) return;
    setCustomizing(true);
    try {
      await apiClient.customizeStyle(sessionId, {
        font_family: fontFamily,
        body_font_size_pt: bodyFontSizePt,
        h1_size_pt: h1SizePt,
        h2_size_pt: h2SizePt,
        line_spacing: lineSpacing,
        margin_inches: marginInches,
        accent_color: accentColor,
        auto_number_headings: autoNumberHeadings,
        add_toc: addToc
      });
      await fetchFormatted();
      showToast('✅ Custom styling applied successfully!', 'success');
    } catch (err: any) {
      console.error('Failed customizer update:', err);
      showToast('Failed to apply changes: ' + (err.message || err), 'error');
    } finally {
      setCustomizing(false);
    }
  };

  useEffect(() => {
    if (!currentUser || !sessionId) return;
    const pending = sessionStorage.getItem('docter_pending_download');
    if (pending === 'docx') {
      sessionStorage.removeItem('docter_pending_download');
      handleDownload();
    } else if (pending === 'pdf') {
      sessionStorage.removeItem('docter_pending_download');
      handleDownloadPdf();
    }
  }, [currentUser, sessionId]);

  if (!sessionId) return <Navigate to="/" replace />;

  const handleDownload = async () => {
    if (!currentUser) {
      setLoginPromptType('docx');
      return;
    }
    setDownloadingType('docx');
    try {
      const baseName = filename ? filename.replace(/\.[^/.]+$/, '').replace(/_formatted$/, '') : `document_${sessionId.slice(0, 8)}`;
      await apiClient.downloadDocument(sessionId, `${baseName}_formatted.docx`);
    } catch (err: any) {
      alert('Failed to download document: ' + err.message);
    } finally {
      setDownloadingType(null);
    }
  };

  const handleDownloadPdf = async () => {
    if (!currentUser) {
      setLoginPromptType('pdf');
      return;
    }
    setDownloadingType('pdf');
    try {
      const baseName = filename ? filename.replace(/\.[^/.]+$/, '').replace(/_formatted$/, '') : `document_${sessionId.slice(0, 8)}`;
      await apiClient.downloadPdf(sessionId, `${baseName}_formatted.pdf`);
    } catch (err: any) {
      alert('Failed to download PDF: ' + err.message);
    } finally {
      setDownloadingType(null);
    }
  };

  const displayedFormattedPage = Math.min(page, formattedTotalPages);
  const displayedOriginalPage = Math.min(page, originalTotalPages);

  return (
    <motion.div className="preview-page-wrapper" initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ display: 'flex', height: 'calc(100dvh - 64px)', gap: 0, overflow: 'hidden', backgroundColor: 'var(--bg-main)' }}>

      {/* ── Toast Notification ── */}
      {toast && (
        <div style={{
          position: 'fixed', bottom: '2rem', right: '2rem', zIndex: 9999,
          padding: '0.875rem 1.25rem', borderRadius: 'var(--radius-md)',
          backgroundColor: toast.type === 'success' ? '#064E3B' : '#7F1D1D',
          color: 'white', fontSize: '0.9rem', fontWeight: 500,
          boxShadow: '0 8px 24px rgba(0,0,0,0.25)',
          display: 'flex', alignItems: 'center', gap: '0.5rem',
          maxWidth: '380px', animation: 'fadeInUp 0.25s ease'
        }}>
          {toast.msg}
        </div>
      )}

      {/* ═══════════════════════════════════════ LEFT SIDEBAR ═══════════════════════════════════════ */}
      <div className="preview-sidebar" style={{
        width: '270px',
        minWidth: '270px',
        height: '100%',
        backgroundColor: 'var(--bg-panel)',
        borderRight: '1px solid var(--border)',
        display: 'flex',
        flexDirection: 'column',
        overflowY: 'auto',
        overflowX: 'hidden',
        boxShadow: '2px 0 12px rgba(0,0,0,0.04)'
      }}>

        {/* Sidebar Header */}
        <div style={{ padding: '1.25rem 1.25rem 1rem', borderBottom: '1px solid var(--border)' }}>
          <h1 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: 'var(--primary)', letterSpacing: '-0.02em' }}>
            Formatting Preview
          </h1>
          <p style={{ margin: '0.3rem 0 0', fontSize: '0.78rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {filename}
          </p>
        </div>

        {/* ─── AI Tools Section ─── */}
        <div style={{ padding: '1rem 1rem 0.5rem' }}>
          <div style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '0.6rem' }}>
            AI Tools
          </div>

          <button
            onClick={() => setIsChatOpen(true)}
            className="preview-sidebar-btn btn-blue"
          >
            <MessageSquare size={16} color="var(--accent)" />
            <span>Ask Docter AI</span>
          </button>

          <button
            onClick={() => setShowRewriterModal(true)}
            className="preview-sidebar-btn btn-purple"
          >
            <Sparkles size={16} color="var(--ink-warm)" />
            <span>AI Rewriter</span>
          </button>

          <button
            onClick={handleOpenLayoutInspector}
            className="preview-sidebar-btn btn-green"
          >
            <Layout size={16} color="var(--success)" />
            <span>Page Break Inspector</span>
          </button>
        </div>

        {/* ─── Style & Report Section ─── */}
        <div style={{ padding: '0.5rem 1rem 0.5rem' }}>
          <div style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '0.6rem', marginTop: '0.4rem' }}>
            Style & Report
          </div>

          <button
            onClick={() => setShowCustomizer(!showCustomizer)}
            className={`preview-sidebar-btn btn-orange ${showCustomizer ? 'open' : 'closed'}`}
          >
            <Palette size={16} color="var(--warning)" />
            <span>Customize Style & Fonts</span>
            <ChevronDown size={13} style={{ marginLeft: 'auto', transform: showCustomizer ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s ease' }} />
          </button>

          {/* Inline Customizer Panel (expands below button) */}
          <AnimatePresence>
            {showCustomizer && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                style={{ overflow: 'hidden', marginBottom: '0.45rem' }}
              >
                <div style={{ backgroundColor: 'var(--bg-panel)', border: '1px solid var(--border-strong)', borderRadius: '6px', padding: '0.9rem 0.85rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>

                  {customizing && (
                    <div style={{ fontSize: '0.75rem', color: 'var(--accent)', display: 'flex', alignItems: 'center', gap: '0.3rem', fontWeight: 600 }}>
                      <RefreshCw size={12} className="spin" /> Updating preview live...
                    </div>
                  )}

                  {/* Font Family */}
                  <div>
                    <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.3rem' }}>Font Family</label>
                    <select value={fontFamily} onChange={(e) => setFontFamily(e.target.value)}
                      style={{ width: '100%', padding: '0.45rem 0.6rem', borderRadius: '6px', border: '1px solid var(--border-strong)', backgroundColor: 'var(--bg-card)', fontSize: '0.82rem', fontWeight: 600, color: 'var(--primary)', cursor: 'pointer', outline: 'none' }}>
                      <option value="Calibri">Calibri (Corporate)</option>
                      <option value="Times New Roman">Times New Roman (Academic)</option>
                      <option value="Inter">Inter (Modern)</option>
                      <option value="Arial">Arial (Sans)</option>
                      <option value="Georgia">Georgia (Serif)</option>
                      <option value="Garamond">Garamond (Editorial)</option>
                      <option value="Aptos">Aptos (Modern Office)</option>
                      <option value="Segoe UI">Segoe UI</option>
                      <option value="Helvetica">Helvetica</option>
                      {!['Calibri', 'Times New Roman', 'Inter', 'Arial', 'Georgia', 'Garamond', 'Aptos', 'Segoe UI', 'Helvetica'].includes(fontFamily) && (
                        <option value={fontFamily}>{fontFamily} (Detected)</option>
                      )}
                    </select>
                  </div>

                  {/* Body Font Size */}
                  <div>
                    <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.3rem' }}>Body Text Size</label>
                    <select value={bodyFontSizePt} onChange={(e) => setBodyFontSizePt(parseFloat(e.target.value))}
                      style={{ width: '100%', padding: '0.45rem 0.6rem', borderRadius: '6px', border: '1px solid var(--border-strong)', backgroundColor: 'var(--bg-card)', fontSize: '0.82rem', fontWeight: 600, color: 'var(--primary)', cursor: 'pointer', outline: 'none' }}>
                      <option value={10.0}>10 pt (Compact)</option>
                      <option value={11.0}>11 pt (Standard)</option>
                      <option value={12.0}>12 pt (Academic)</option>
                      <option value={14.0}>14 pt (Large Print)</option>
                      {![10.0, 11.0, 12.0, 14.0].includes(bodyFontSizePt) && (
                        <option value={bodyFontSizePt}>{bodyFontSizePt} pt (Detected)</option>
                      )}
                    </select>
                  </div>

                  {/* Heading Scale */}
                  <div>
                    <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.3rem' }}>Heading Scale</label>
                    <select value={`${h1SizePt}-${h2SizePt}`}
                      onChange={(e) => { const [h1, h2] = e.target.value.split('-').map(Number); setH1SizePt(h1); setH2SizePt(h2); }}
                      style={{ width: '100%', padding: '0.45rem 0.6rem', borderRadius: '6px', border: '1px solid var(--border-strong)', backgroundColor: 'var(--bg-card)', fontSize: '0.82rem', fontWeight: 600, color: 'var(--primary)', cursor: 'pointer', outline: 'none' }}>
                      <option value="16-13">Standard (H1: 16pt, H2: 13pt)</option>
                      <option value="18-14">Executive (H1: 18pt, H2: 14pt)</option>
                      <option value="20-15">Impact (H1: 20pt, H2: 15pt)</option>
                      <option value="14-12">Compact (H1: 14pt, H2: 12pt)</option>
                      {!['16-13', '18-14', '20-15', '14-12'].includes(`${h1SizePt}-${h2SizePt}`) && (
                        <option value={`${h1SizePt}-${h2SizePt}`}>Custom (H1: {h1SizePt}pt, H2: {h2SizePt}pt)</option>
                      )}
                    </select>
                  </div>

                  {/* Line Spacing */}
                  <div>
                    <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.3rem' }}>Line Spacing</label>
                    <select value={lineSpacing} onChange={(e) => setLineSpacing(parseFloat(e.target.value))}
                      style={{ width: '100%', padding: '0.45rem 0.6rem', borderRadius: '6px', border: '1px solid var(--border-strong)', backgroundColor: 'var(--bg-card)', fontSize: '0.82rem', fontWeight: 600, color: 'var(--primary)', cursor: 'pointer', outline: 'none' }}>
                      <option value={1.0}>1.0x Single</option>
                      <option value={1.15}>1.15x Compact</option>
                      <option value={1.5}>1.5x Standard</option>
                      <option value={2.0}>2.0x Double</option>
                      {![1.0, 1.15, 1.5, 2.0].includes(lineSpacing) && (
                        <option value={lineSpacing}>{lineSpacing}x (Detected)</option>
                      )}
                    </select>
                  </div>

                  {/* Page Margins */}
                  <div>
                    <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.3rem' }}>Page Margins</label>
                    <select value={marginInches} onChange={(e) => setMarginInches(parseFloat(e.target.value))}
                      style={{ width: '100%', padding: '0.45rem 0.6rem', borderRadius: '6px', border: '1px solid var(--border-strong)', backgroundColor: 'var(--bg-card)', fontSize: '0.82rem', fontWeight: 600, color: 'var(--primary)', cursor: 'pointer', outline: 'none' }}>
                      <option value={1.0}>1.0 in — Standard</option>
                      <option value={0.75}>0.75 in — Narrow</option>
                      <option value={1.25}>1.25 in — Wide</option>
                      {![0.75, 1.0, 1.25].includes(marginInches) && (
                        <option value={marginInches}>{marginInches} in (Detected)</option>
                      )}
                    </select>
                  </div>

                  {/* Accent Color */}
                  <div>
                    <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.4rem' }}>Heading Ink</label>
                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
                      {STANDARD_DOC_COLORS.map((swatch) => {
                        const isSelected = accentColor.toUpperCase() === swatch.hex.toUpperCase();
                        return (
                          <button
                            key={swatch.hex}
                            onClick={() => setAccentColor(swatch.hex)}
                            title={swatch.name}
                            style={{
                              width: '24px', height: '24px', borderRadius: '50%',
                              backgroundColor: swatch.bg,
                              border: isSelected ? '2px solid var(--bg-card)' : '1px solid var(--border-strong)',
                              cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                              transition: 'transform 0.15s ease', outline: isSelected ? '2px solid var(--primary)' : 'none',
                              transform: isSelected ? 'scale(1.12)' : 'scale(1)'
                            }}
                          >
                            {isSelected && <Check size={12} color="white" />}
                          </button>
                        );
                      })}
                      <label title="Pick Custom Ink" style={{ position: 'relative', width: '24px', height: '24px', borderRadius: '50%', backgroundColor: 'var(--bg-card)', border: '1px dashed var(--border-strong)', color: 'var(--text-muted)', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        +
                        <input type="color" value={`#${accentColor}`.toLowerCase()} onChange={(e) => setAccentColor(e.target.value.replace('#', ''))} style={{ opacity: 0, width: '100%', height: '100%', cursor: 'pointer', position: 'absolute', top: 0, left: 0 }} />
                      </label>
                    </div>
                  </div>

                  {/* Toggles */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', paddingTop: '0.35rem', borderTop: '1px solid var(--border)' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer', color: 'var(--text-main)' }}>
                      <input type="checkbox" checked={autoNumberHeadings} onChange={(e) => setAutoNumberHeadings(e.target.checked)} /> Auto-number Headings
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer', color: 'var(--text-main)' }}>
                      <input type="checkbox" checked={addToc} onChange={(e) => setAddToc(e.target.checked)} /> Include Table of Contents
                    </label>
                    <button
                      onClick={handleApplyChanges}
                      disabled={customizing}
                      className="btn btn-primary"
                      style={{
                        marginTop: '0.5rem', padding: '0.55rem 0', borderRadius: '6px',
                        fontWeight: 600, fontSize: '0.8rem',
                        cursor: customizing ? 'not-allowed' : 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem',
                        boxShadow: 'var(--shadow-sm)', opacity: customizing ? 0.7 : 1
                      }}
                    >
                      {customizing ? <RefreshCw size={14} className="spin" /> : <Check size={14} />}
                      {customizing ? 'Applying...' : 'Apply Changes'}
                    </button>
                  </div>
                </div>
                {loginPromptType && (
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
          onClick={() => setLoginPromptType(null)}
        >
          <div
            className="card card-static"
            style={{ maxWidth: '400px', width: '100%', padding: '1.5rem' }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="h3" style={{ margin: '0 0 0.5rem' }}>Login Required</h3>
            <p className="text-muted" style={{ margin: '0 0 1.25rem', fontSize: '0.9rem', lineHeight: 1.5 }}>
              You&apos;ll need to log in to download this document and save it to your library.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button className="btn btn-secondary" onClick={() => setLoginPromptType(null)}>Cancel</button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  sessionStorage.setItem('docter_pending_download', loginPromptType);
                  setLoginPromptType(null);
                  navigate('/login?redirect=/preview');
                }}
              >
                Log in to Download
              </button>
            </div>
          </div>
        </div>
      )}
    </motion.div>
            )}
          </AnimatePresence>

          <button
            onClick={() => navigate('/report')}
            className="preview-sidebar-btn btn-blue"
          >
            <FileBarChart2 size={16} color="var(--accent)" />
            <span>Summary Report</span>
          </button>
        </div>

        {/* ─── Document Stats Section ─── */}
        {docStats && (
          <div style={{ padding: '0.5rem 1rem 0.5rem' }}>
            <div style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '0.6rem', marginTop: '0.2rem' }}>
              Document Stats
            </div>
            <div style={{ backgroundColor: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '6px', padding: '0.65rem 0.5rem', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem' }}>
              {[
                { label: 'Words', value: docStats.wordCount.toLocaleString() },
                { label: 'Paragraphs', value: docStats.paragraphs },
                { label: 'Headings', value: docStats.headings },
                { label: 'Read Time', value: `~${docStats.readingMinutes}m` },
                { label: 'Tables', value: docStats.tables },
                { label: 'Lists', value: docStats.lists },
              ].map(stat => (
                <div key={stat.label} style={{ textAlign: 'center', padding: '0.35rem 0.2rem', borderRadius: '4px', backgroundColor: 'var(--bg-panel)' }}>
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 500 }}>{stat.label}</div>
                  <div style={{ fontSize: '0.9rem', fontWeight: 700, fontFamily: 'var(--font-mono)', color: 'var(--primary)', marginTop: '0.1rem' }}>{stat.value}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ─── View Switcher Section ─── */}
        <div style={{ padding: '0.5rem 1rem 0.5rem' }}>
          <div style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '0.6rem', marginTop: '0.4rem' }}>
            View Mode
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', backgroundColor: 'var(--bg-main)', padding: '4px', borderRadius: '8px', border: '1px solid var(--border)' }}>
            {([
              { mode: 'split' as ViewMode, icon: <Columns size={15} />, label: 'Side-by-Side Split', color: 'var(--accent)' },
              { mode: 'formatted' as ViewMode, icon: <Sparkles size={15} />, label: 'Formatted (After)', color: 'var(--success)' },
              { mode: 'original' as ViewMode, icon: <FileText size={15} />, label: 'Original (Before)', color: 'var(--warning)' },
            ]).map(({ mode, icon, label, color }) => (
              <button key={mode} onClick={() => setViewMode(mode)} style={{
                display: 'flex', alignItems: 'center', gap: '0.5rem',
                padding: '0.5rem 0.75rem', borderRadius: '6px', border: 'none',
                cursor: 'pointer', fontSize: '0.83rem', fontWeight: 600, textAlign: 'left',
                backgroundColor: viewMode === mode ? 'var(--bg-card)' : 'transparent',
                color: viewMode === mode ? color : 'var(--text-muted)',
                boxShadow: viewMode === mode ? 'var(--shadow-sm)' : 'none',
                transition: 'all 0.15s ease'
              }}>
                {icon} {label}
              </button>
            ))}
          </div>
        </div>

        {/* ─── Pagination Section ─── */}
        {(() => {
          const effectiveMaxPages = Math.max(1, formattedTotalPages, originalTotalPages, maxPages);
          return (
            <div style={{ padding: '0.5rem 1rem 1rem' }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '0.6rem', marginTop: '0.4rem' }}>
                Navigation
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', backgroundColor: 'var(--bg-main)', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)' }}>
                <button
                  onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1}
                  style={{ background: 'none', border: 'none', cursor: page <= 1 ? 'not-allowed' : 'pointer', color: page <= 1 ? 'var(--text-muted)' : 'var(--primary)', padding: '0.2rem', display: 'flex', borderRadius: '4px' }}
                ><ChevronLeft size={18} /></button>
                <span style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--primary)' }}>Page {page} of {effectiveMaxPages}</span>
                <button
                  onClick={() => setPage(p => Math.min(effectiveMaxPages, p + 1))} disabled={page >= effectiveMaxPages}
                  style={{ background: 'none', border: 'none', cursor: page >= effectiveMaxPages ? 'not-allowed' : 'pointer', color: page >= effectiveMaxPages ? 'var(--text-muted)' : 'var(--primary)', padding: '0.2rem', display: 'flex', borderRadius: '4px' }}
                ><ChevronRight size={18} /></button>
              </div>
            </div>
          );
        })()}

        {/* ─── Download Section (sticky bottom) ─── */}
        <div style={{ marginTop: 'auto', padding: '0.75rem 1rem 1.25rem', borderTop: '1px solid var(--border)' }}>
          <div style={{ position: 'relative' }}>
            <button
              onClick={() => !downloadingType && setIsDownloadOpen(!isDownloadOpen)}
              disabled={downloadingType !== null}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', width: '100%',
                padding: '0.7rem 1rem', borderRadius: '6px', border: '1px solid var(--accent)',
                backgroundColor: 'var(--accent)',
                color: 'white', fontWeight: 700, fontSize: '0.88rem',
                cursor: 'pointer', transition: 'all 0.15s ease',
                boxShadow: 'var(--shadow-sm)'
              }}
            >
              {downloadingType ? (
                <>
                  <RefreshCw size={16} className="spin" style={{ animation: 'spin 1s linear infinite' }} />
                  {downloadingType === 'pdf' ? 'Generating .pdf...' : 'Preparing .docx...'}
                </>
              ) : (
                <>
                  <Download size={16} /> Download Document <ChevronDown size={13} style={{ transform: isDownloadOpen ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s ease' }} />
                </>
              )}
            </button>

            {isDownloadOpen && (
              <div
                style={{
                  position: 'absolute', bottom: '115%', left: 0, right: 0,
                  backgroundColor: 'var(--bg-card)', borderRadius: '6px', border: '1px solid var(--border)',
                  boxShadow: 'var(--shadow-lg)', zIndex: 300, padding: '0.4rem',
                  display: 'flex', flexDirection: 'column', gap: '0.2rem'
                }}
                onMouseLeave={() => setIsDownloadOpen(false)}
              >
                <button
                  onClick={() => { handleDownload(); setIsDownloadOpen(false); }}
                  className="preview-sidebar-btn btn-download-word"
                  style={{ marginBottom: 0, border: 'none', boxShadow: 'none' }}
                >
                  <FileText size={16} color="var(--accent)" /> Download Word (.docx)
                </button>
                <button
                  onClick={() => { handleDownloadPdf(); setIsDownloadOpen(false); }}
                  className="preview-sidebar-btn btn-download-pdf"
                  style={{ marginBottom: 0, border: 'none', boxShadow: 'none' }}
                >
                  <Download size={16} color="var(--error)" /> Download PDF (.pdf)
                </button>
              </div>
            )}
          </div>
        </div>

      </div>

      {/* ═══════════════════════════════════════ MAIN PREVIEW AREA ═══════════════════════════════════════ */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>

        {/* Preview cards container */}
        <div className="preview-cards-container preview-canvas-surface" style={{
          flex: 1,
          padding: '1.5rem',
          overflowY: 'auto',
          display: 'flex',
          gap: '1.5rem',
          justifyContent: 'center',
          alignItems: 'flex-start'
        }}>

          {/* Left Panel: Original Draft (Before) */}
          {(viewMode === 'split' || viewMode === 'original') && (
            <div className="preview-card-panel" style={{ flex: 1, maxWidth: viewMode === 'split' ? '580px' : '800px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <div style={{ width: '100%', marginBottom: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.75rem', fontFamily: 'var(--font-mono)', fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase', padding: '0.25rem 0.7rem', borderRadius: '4px', backgroundColor: 'var(--bg-card)', color: 'var(--warning)', border: '1px solid var(--border-strong)' }}>
                  ORIGINAL · P.{displayedOriginalPage}/{originalTotalPages}
                </span>
                {originalSrc && (
                  <button
                    onClick={() => setModalImage({ src: originalSrc, title: `Original Draft (Page ${displayedOriginalPage})` })}
                    style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '0.78rem', fontWeight: 600 }}
                  >
                    <Maximize2 size={13} /> Full Page
                  </button>
                )}
              </div>
              <div
                onClick={() => originalSrc && setModalImage({ src: originalSrc, title: `Original Draft (Page ${displayedOriginalPage})` })}
                style={{
                  position: 'relative', width: '100%', backgroundColor: 'white',
                  boxShadow: '0 4px 24px rgba(0,0,0,0.1)', borderRadius: '6px', overflow: 'hidden', minHeight: '600px',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer'
                }}
              >
                {loadingOriginal && <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Rendering original draft...</div>}
                {errorOriginal && <div style={{ color: 'var(--error)' }}>{errorOriginal}</div>}
                {!loadingOriginal && !errorOriginal && (
                  originalSvgHtml ? (
                    <div style={{ width: '100%', height: 'auto', display: 'block' }} dangerouslySetInnerHTML={{ __html: originalSvgHtml }} />
                  ) : originalSrc ? (
                    <img
                      src={originalSrc}
                      alt={`Original Page ${displayedOriginalPage}`}
                      style={{
                        width: '100%',
                        height: 'auto',
                        display: 'block'
                      }}
                    />
                  ) : null
                )}
              </div>
            </div>
          )}

          {/* Right Panel: Formatted Result (After) */}
          {(viewMode === 'split' || viewMode === 'formatted') && (
            <div className="preview-card-panel" style={{ flex: 1, maxWidth: viewMode === 'split' ? '580px' : '800px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <div style={{ width: '100%', marginBottom: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.75rem', fontFamily: 'var(--font-mono)', fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase', padding: '0.25rem 0.7rem', borderRadius: '4px', backgroundColor: 'var(--bg-card)', color: 'var(--success)', border: '1px solid var(--border-strong)' }}>
                  TYPESET · P.{displayedFormattedPage}/{formattedTotalPages}
                </span>
                {(formattedSrc || formattedSvgHtml) && (
                  <button
                    onClick={() => setModalImage({ src: formattedSrc || `data:image/svg+xml;utf8,${encodeURIComponent(formattedSvgHtml || '')}`, title: `Formatted Result (Page ${displayedFormattedPage})` })}
                    style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '0.78rem', fontWeight: 600 }}
                  >
                    <Maximize2 size={13} /> Full Page
                  </button>
                )}
              </div>
              <div
                onClick={() => setModalImage({ src: formattedSrc || `data:image/svg+xml;utf8,${encodeURIComponent(formattedSvgHtml || '')}`, title: `Formatted Result (Page ${displayedFormattedPage})` })}
                style={{
                  position: 'relative', width: '100%', backgroundColor: 'white',
                  boxShadow: '0 4px 24px rgba(0,0,0,0.1)', borderRadius: '6px', overflow: 'hidden', minHeight: '600px',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer'
                }}
              >
                {loadingFormatted && <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Rendering formatted preview...</div>}
                {errorFormatted && <div style={{ color: 'var(--error)' }}>{errorFormatted}</div>}
                {!loadingFormatted && !errorFormatted && (
                  formattedSvgHtml ? (
                    <div style={{ width: '100%', height: 'auto', display: 'block' }} dangerouslySetInnerHTML={{ __html: formattedSvgHtml }} />
                  ) : formattedSrc ? (
                    <img
                      src={formattedSrc}
                      alt={`Formatted Page ${displayedFormattedPage}`}
                      style={{
                        width: '100%',
                        height: 'auto',
                        display: 'block'
                      }}
                    />
                  ) : null
                )}
              </div>
            </div>
          )}

        </div>

        {/* Mobile Sticky Bottom Pagination Bar */}
        <div className="mobile-only" style={{
          position: 'sticky', bottom: 0, left: 0, right: 0, zIndex: 90,
          backgroundColor: 'white', borderTop: '1px solid var(--border)',
          padding: '0.65rem 1rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          boxShadow: '0 -4px 16px rgba(0,0,0,0.08)'
        }}>
          <button
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="btn btn-secondary"
            style={{ padding: '0.45rem 0.85rem', fontSize: '0.82rem', gap: '0.2rem' }}
          >
            <ChevronLeft size={16} /> Prev
          </button>
          <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--primary)' }}>
            Page {page} of {maxPages}
          </span>
          <button
            onClick={() => setPage(p => Math.min(maxPages, p + 1))}
            disabled={page >= maxPages}
            className="btn btn-secondary"
            style={{ padding: '0.45rem 0.85rem', fontSize: '0.82rem', gap: '0.2rem' }}
          >
            Next <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {/* Full Page High-Res Lightbox Modal */}
      <AnimatePresence>
        {modalImage && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setModalImage(null)}
            style={{
              position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 9999,
              backgroundColor: 'rgba(15, 23, 42, 0.92)', backdropFilter: 'blur(8px)',
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '2rem'
            }}
          >
            <div onClick={(e) => e.stopPropagation()} style={{ position: 'absolute', top: '20px', left: '24px', right: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'white', zIndex: 10000 }}>
              <h3 style={{ margin: 0, color: 'white', fontSize: '1.1rem', fontWeight: 600 }}>{modalImage.title}</h3>
              <button onClick={() => setModalImage(null)} style={{ background: 'rgba(255,255,255,0.15)', border: 'none', color: 'white', borderRadius: '50%', padding: '0.5rem', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <X size={22} />
              </button>
            </div>
            <div onClick={(e) => e.stopPropagation()} style={{ maxHeight: '90vh', maxWidth: '90vw', overflow: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'center', marginTop: '2rem' }}>
              <img src={modalImage.src} alt={modalImage.title} style={{ maxHeight: '85vh', maxWidth: '85vw', objectFit: 'contain', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)', borderRadius: '6px', backgroundColor: 'white' }} />
            </div>
            {loginPromptType && (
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
          onClick={() => setLoginPromptType(null)}
        >
          <div
            className="card card-static"
            style={{ maxWidth: '400px', width: '100%', padding: '1.5rem' }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="h3" style={{ margin: '0 0 0.5rem' }}>Login Required</h3>
            <p className="text-muted" style={{ margin: '0 0 1.25rem', fontSize: '0.9rem', lineHeight: 1.5 }}>
              You&apos;ll need to log in to download this document and save it to your library.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button className="btn btn-secondary" onClick={() => setLoginPromptType(null)}>Cancel</button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  sessionStorage.setItem('docter_pending_download', loginPromptType);
                  setLoginPromptType(null);
                  navigate('/login?redirect=/preview');
                }}
              >
                Log in to Download
              </button>
            </div>
          </div>
        </div>
      )}
    </motion.div>
        )}
      </AnimatePresence>

      {/* Interactive AI Chat Drawer */}
      <ChatDrawer isOpen={isChatOpen} onClose={() => setIsChatOpen(false)} sessionId={sessionId} filename={filename} />

      {/* WHOLE-DOCUMENT AI REWRITER MODAL */}
      {showRewriterModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card" style={{ maxWidth: '540px', width: '100%', padding: '1.75rem', textAlign: 'left' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--ink-warm)' }}>
                <Sparkles size={20} /> Whole-Document AI Tone Rewriter
              </h3>
              <button onClick={() => setShowRewriterModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}><X size={20} /></button>
            </div>
            <p className="text-muted" style={{ fontSize: '0.9rem', marginBottom: '1.25rem', lineHeight: 1.5 }}>
              Select a tone transformation to apply across all body paragraphs. Headings and document structure will be preserved.
            </p>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.5rem' }}>Select Tone / Transformation:</label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.65rem', marginBottom: '1.5rem' }}>
              {([
                { key: 'executive' as const, label: 'Executive & Formal', desc: 'Corporate & professional tone' },
                { key: 'simplify' as const, label: 'Simplify Jargon', desc: 'Clear for general audience' },
                { key: 'shorten' as const, label: 'Shorten & Concise', desc: 'Trims wordy text preserving facts' },
                { key: 'grammar' as const, label: 'Fix Active Voice', desc: 'Fixes passive voice & grammar' },
              ]).map(({ key, label, desc }) => (
                <button key={key} onClick={() => setRewriteMode(key)} style={{
                  padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)',
                  fontSize: '0.88rem', fontWeight: 600, cursor: 'pointer', textAlign: 'left',
                  backgroundColor: rewriteMode === key ? 'var(--ink-warm-subtle)' : 'var(--bg-panel)',
                  color: rewriteMode === key ? 'var(--ink-warm)' : 'var(--primary)',
                  borderColor: rewriteMode === key ? 'var(--ink-warm)' : 'var(--border)',
                  boxShadow: rewriteMode === key ? '0 0 0 1px var(--ink-warm)' : 'none'
                }}>
                  <div style={{ fontSize: '0.95rem', marginBottom: '0.2rem' }}>{label}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 400 }}>{desc}</div>
                </button>
              ))}
            </div>
            <div style={{ padding: '0.85rem 1rem', borderRadius: 'var(--radius-md)', backgroundColor: 'var(--warning-subtle)', border: '1px solid var(--border-strong)', fontSize: '0.85rem', color: 'var(--warning)', marginBottom: '1.25rem', lineHeight: 1.4 }}>
              <strong>Confirmation:</strong> Are you sure you want to rewrite all body paragraphs into <strong>{rewriteMode.toUpperCase()}</strong> tone? The output preview will update live.
            </div>
            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <button className="btn btn-secondary" onClick={() => setShowRewriterModal(false)} style={{ flex: 1 }}>Cancel</button>
              <button className="btn btn-primary" disabled={isRewriting} onClick={handleWholeDocumentRewrite} style={{ flex: 1, gap: '0.5rem', backgroundColor: 'var(--ink-warm)', borderColor: 'var(--ink-warm)', color: 'white' }}>
                {isRewriting ? <RefreshCw size={16} className="spin" /> : <Sparkles size={16} />}
                {isRewriting ? 'Rewriting...' : 'Confirm & Apply Rewrite'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PAGE BREAK & WIDOW INSPECTOR MODAL */}
      {showLayoutModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card" style={{ maxWidth: '500px', width: '100%', padding: '1.75rem', textAlign: 'left' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--success)' }}>
                <Layout size={20} /> Page Break & Widow Inspector
              </h3>
              <button onClick={() => setShowLayoutModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}><X size={20} /></button>
            </div>
            {inspectingLayout ? (
              <div style={{ textAlign: 'center', padding: '2rem 0', color: 'var(--text-muted)' }}>
                <RefreshCw size={24} className="spin" color="var(--accent)" style={{ margin: '0 auto 0.75rem' }} />
                <p>Analyzing page breaks & paragraph boundaries...</p>
              </div>
            ) : layoutData && (
              <div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem', marginBottom: '1.5rem' }}>
                  <div style={{ padding: '0.85rem', borderRadius: 'var(--radius-md)', backgroundColor: 'var(--accent-subtle)', border: '1px solid var(--border-strong)' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--accent)', fontWeight: 700 }}>Total Paragraphs</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--primary)' }}>{layoutData.total_paragraphs}</div>
                  </div>
                  <div style={{ padding: '0.85rem', borderRadius: 'var(--radius-md)', backgroundColor: 'var(--accent-subtle)', border: '1px solid var(--border-strong)' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--accent)', fontWeight: 700 }}>Heading Count</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--primary)' }}>{layoutData.heading_count}</div>
                  </div>
                  <div style={{ padding: '0.85rem', borderRadius: 'var(--radius-md)', backgroundColor: 'var(--warning-subtle)', border: '1px solid var(--border-strong)' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--warning)', fontWeight: 700 }}>Unprotected Headings</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--warning)' }}>{layoutData.headings_without_keep_with_next}</div>
                  </div>
                  <div style={{ padding: '0.85rem', borderRadius: 'var(--radius-md)', backgroundColor: 'var(--warning-subtle)', border: '1px solid var(--border-strong)' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--warning)', fontWeight: 700 }}>Orphan Line Risks</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--warning)' }}>{layoutData.orphan_line_risks}</div>
                  </div>
                </div>
                <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)', marginBottom: '1.5rem', lineHeight: 1.5 }}>
                  Unprotected headings sit at risk of splitting across page boundaries. Click below to automatically enforce <code>keep_with_next</code> and <code>widow_control</code>.
                </div>
                <div style={{ display: 'flex', gap: '0.75rem' }}>
                  <button className="btn btn-secondary" onClick={() => setShowLayoutModal(false)} style={{ flex: 1 }}>Close</button>
                  <button className="btn btn-primary" disabled={fixingLayout} onClick={handleFixLayoutBreaks} style={{ flex: 1, gap: '0.4rem', backgroundColor: 'var(--success)', borderColor: 'var(--success)', color: 'white' }}>
                    {fixingLayout ? <RefreshCw size={16} className="spin" /> : <Sparkles size={16} />}
                    {fixingLayout ? 'Fixing Layout...' : 'Fix Page Breaks'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {loginPromptType && (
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
          onClick={() => setLoginPromptType(null)}
        >
          <div
            className="card card-static"
            style={{ maxWidth: '400px', width: '100%', padding: '1.5rem' }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="h3" style={{ margin: '0 0 0.5rem' }}>Login Required</h3>
            <p className="text-muted" style={{ margin: '0 0 1.25rem', fontSize: '0.9rem', lineHeight: 1.5 }}>
              You&apos;ll need to log in to download this document and save it to your library.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button className="btn btn-secondary" onClick={() => setLoginPromptType(null)}>Cancel</button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  sessionStorage.setItem('docter_pending_download', loginPromptType);
                  setLoginPromptType(null);
                  navigate('/login?redirect=/preview');
                }}
              >
                Log in to Download
              </button>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
};

export default PreviewPage;

