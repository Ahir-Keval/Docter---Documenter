import React from 'react';
import { motion } from 'framer-motion';
import { Sparkles, ShieldCheck, Cpu, Layers, CheckCircle2, Zap, ArrowLeft, Heart, Globe, Users } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const AboutPage: React.FC = () => {
  const navigate = useNavigate();

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="container" style={{ paddingBottom: '4rem' }}>
      <div style={{ maxWidth: '820px', margin: '0 auto' }}>
        
        {/* Back Button */}
        <button
          onClick={() => navigate(-1)}
          className="btn btn-secondary"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', marginBottom: '2rem', fontSize: '0.85rem' }}
        >
          <ArrowLeft size={16} /> Back
        </button>

        {/* Hero Banner */}
        <div style={{ textAlign: 'center', marginBottom: '3.5rem' }}>
          <span style={{ fontSize: '0.82rem', fontWeight: 700, padding: '0.35rem 0.9rem', borderRadius: '20px', backgroundColor: 'rgba(59,130,246,0.1)', color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            ⚡ ABOUT DOCTER AI STUDIO
          </span>
          <h1 className="h1" style={{ marginTop: '0.75rem', marginBottom: '0.75rem', fontSize: '2.5rem' }}>
            Reinventing Document Aesthetics
          </h1>
          <p className="text-muted" style={{ fontSize: '1.15rem', maxWidth: '620px', margin: '0 auto', lineHeight: 1.6 }}>
            Docter (Documenter) bridges the gap between raw Word drafts and publication-grade reports using automated typography logic and streaming AI Q&A.
          </p>
        </div>

        {/* Core Pillars Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.5rem', marginBottom: '3.5rem' }}>
          <div className="card" style={{ padding: '1.75rem' }}>
            <Sparkles size={32} color="var(--accent)" style={{ marginBottom: '0.75rem' }} />
            <h3 style={{ fontSize: '1.1rem', margin: '0 0 0.5rem 0' }}>Strict 60/40 Design Logic</h3>
            <p className="text-muted" style={{ fontSize: '0.9rem', margin: 0, lineHeight: 1.5 }}>
              Enforces asymmetric heading ratios, widow/orphan paragraph protection, baseline grid line spacing, and uniform 1-inch margins.
            </p>
          </div>

          <div className="card" style={{ padding: '1.75rem' }}>
            <Cpu size={32} color="#059669" style={{ marginBottom: '0.75rem' }} />
            <h3 style={{ fontSize: '1.1rem', margin: '0 0 0.5rem 0' }}>Streaming RAG Engine</h3>
            <p className="text-muted" style={{ fontSize: '0.9rem', margin: 0, lineHeight: 1.5 }}>
              Integrates FastEmbed vector similarity search with Pinecone vector database and Groq's Llama 3.3 for real-time document Q&A.
            </p>
          </div>

          <div className="card" style={{ padding: '1.75rem' }}>
            <ShieldCheck size={32} color="#7C3AED" style={{ marginBottom: '0.75rem' }} />
            <h3 style={{ fontSize: '1.1rem', margin: '0 0 0.5rem 0' }}>Enterprise Privacy</h3>
            <p className="text-muted" style={{ fontSize: '0.9rem', margin: 0, lineHeight: 1.5 }}>
              Physical disk sessions and SQLite database records auto-expire after 7 days, maintaining strict confidentiality.
            </p>
          </div>
        </div>

        {/* Technical Architecture Overview */}
        <div className="card" style={{ padding: '2.25rem', marginBottom: '3.5rem' }}>
          <h2 style={{ fontSize: '1.4rem', fontWeight: 700, margin: '0 0 1rem 0' }}>Engineered for Perfection</h2>
          <p className="text-muted" style={{ fontSize: '0.95rem', lineHeight: 1.6, marginBottom: '1.5rem' }}>
            Whether formatting a single project proposal or a batch of 50 academic papers, Docter processes document structures deterministically, preserving your original text while elevating every font, list, and heading.
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem', fontWeight: 600 }}>
              <CheckCircle2 size={16} color="#059669" /> FastEmbed Onnx Local Embeddings
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem', fontWeight: 600 }}>
              <CheckCircle2 size={16} color="#059669" /> Pinecone Vector Indexing
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem', fontWeight: 600 }}>
              <CheckCircle2 size={16} color="#059669" /> Groq Llama 3.3 LLM Streaming
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem', fontWeight: 600 }}>
              <CheckCircle2 size={16} color="#059669" /> LibreOffice & Poppler Conversion
            </div>
          </div>
        </div>

        {/* Footer Mission Callout */}
        <div style={{ padding: '2rem', borderRadius: 'var(--radius-lg)', backgroundColor: 'var(--bg-panel)', border: '1px solid var(--border)', textAlign: 'center' }}>
          <Heart size={28} color="var(--accent)" style={{ margin: '0 auto 0.75rem' }} />
          <h3 style={{ margin: '0 0 0.5rem 0', fontSize: '1.15rem' }}>Built for Researchers & Enterprise Teams</h3>
          <p className="text-muted" style={{ fontSize: '0.9rem', margin: 0 }}>
            Empowering students, engineers, and companies worldwide with automated publication aesthetics.
          </p>
        </div>

      </div>
    </motion.div>
  );
};

export default AboutPage;
