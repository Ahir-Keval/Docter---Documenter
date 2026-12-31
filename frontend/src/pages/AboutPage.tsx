import React from 'react';
import { motion } from 'framer-motion';
import { Sparkles, ShieldCheck, Cpu, CheckCircle2, ArrowLeft, Heart } from 'lucide-react';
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
          <span className="eyebrow">
            About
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
            <div style={{ width:40, height:40, borderRadius:'50%', background:'var(--bg-panel)', display:'flex', alignItems:'center', justifyContent:'center', marginBottom:'1rem' }}>
              <Sparkles size={20} color="var(--text-main)" />
            </div>
            <h3 style={{ fontSize: '1.1rem', margin: '0 0 0.5rem 0' }}>Strict 60/40 Design Logic</h3>
            <p className="text-muted" style={{ fontSize: '0.9rem', margin: 0, lineHeight: 1.5 }}>
              Enforces asymmetric heading ratios, widow/orphan paragraph protection, baseline grid line spacing, and uniform 1-inch margins.
            </p>
          </div>

          <div className="card" style={{ padding: '1.75rem' }}>
            <div style={{ width:40, height:40, borderRadius:'50%', background:'var(--bg-panel)', display:'flex', alignItems:'center', justifyContent:'center', marginBottom:'1rem' }}>
              <Cpu size={20} color="var(--text-main)" />
            </div>
            <h3 style={{ fontSize: '1.1rem', margin: '0 0 0.5rem 0' }}>Streaming RAG Engine</h3>
            <p className="text-muted" style={{ fontSize: '0.9rem', margin: 0, lineHeight: 1.5 }}>
              Integrates FastEmbed vector similarity search with Pinecone vector database and Groq's Llama 3.3 for real-time document Q&A.
            </p>
          </div>

          <div className="card" style={{ padding: '1.75rem' }}>
            <div style={{ width:40, height:40, borderRadius:'50%', background:'var(--bg-panel)', display:'flex', alignItems:'center', justifyContent:'center', marginBottom:'1rem' }}>
              <ShieldCheck size={20} color="var(--text-main)" />
            </div>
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

        {/* Developer & Creator Section */}
        <div className="card" style={{ padding: '2.25rem', marginBottom: '3.5rem', border: '1px solid var(--border)', backgroundColor: 'white' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1.5rem' }}>
            <div>
              <span className="eyebrow">
                Developer & Creator
              </span>
              <h2 style={{ fontSize: '1.4rem', fontWeight: 800, margin: '0.35rem 0 0.35rem 0', color: 'var(--text-main)' }}>
                Keval Bambhaniya
              </h2>
              <p className="text-muted" style={{ fontSize: '0.95rem', margin: 0, maxWidth: '640px', lineHeight: 1.6 }}> 
                Hi! I'm Keval AKA Dr Dhumketu from that footer, creator of Docter AI. I built this because manually fixing ugly Word margins, fonts, and headings wasn't a good use of anyone's life — so I taught an AI to turn formatting chaos into clean, presentable files. Cool isn't it?
              </p>
            </div>

            <a
              href="https://www.linkedin.com/in/keval-bambhaniya"
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.7rem 1.3rem',
                fontSize: '0.9rem',
                fontWeight: 600,
                borderRadius: '12px',
                textDecoration: 'none',
                backgroundColor: '#0A66C2',
                color: 'white',
                border: 'none',
                boxShadow: '0 4px 12px rgba(10,102,194,0.25)',
              }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
              </svg>
              Connect on LinkedIn
            </a>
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
