import React from 'react';
import { Link } from 'react-router-dom';
import { DocTerLogo } from './DocTerLogo';
import { Heart } from 'lucide-react';

export const Footer: React.FC = () => {
  return (
    <footer
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderTop: '1px solid var(--border)',
        padding: '3rem 2rem 2rem',
        marginTop: 'auto',
      }}
    >
      <div
        className="container"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '2.5rem',
          paddingBottom: '2.5rem',
          borderBottom: '1px solid var(--border)',
        }}
      >
        {/* Column 1: Brand & Tagline */}
        <div>
          <Link to="/" style={{ textDecoration: 'none', color: 'inherit', display: 'inline-block', marginBottom: '0.85rem' }}>
            <DocTerLogo size="md" />
          </Link>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', lineHeight: 1.6, margin: '0 0 1rem', maxWidth: '280px' }}>
            AI-powered publication-grade document formatting suite. Transforming Word document chaos into clean, consistent perfection.
          </p>
        </div>

        {/* Column 2: Quick Links */}
        <div>
          <h4 style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-main)', margin: '0 0 1rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Navigation
          </h4>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '0.6rem', fontSize: '0.875rem' }}>
            <li>
              <Link to="/" style={{ color: 'var(--text-muted)', textDecoration: 'none', transition: 'color 0.15s ease' }}>
                Single Document Formatter
              </Link>
            </li>
            <li>
              <Link to="/batch" style={{ color: 'var(--text-muted)', textDecoration: 'none', transition: 'color 0.15s ease' }}>
                Batch Upload Mode
              </Link>
            </li>
            <li>
              <Link to="/history" style={{ color: 'var(--text-muted)', textDecoration: 'none', transition: 'color 0.15s ease' }}>
                My Document Library
              </Link>
            </li>
            <li>
              <Link to="/about" style={{ color: 'var(--text-muted)', textDecoration: 'none', transition: 'color 0.15s ease' }}>About Us</Link>
            </li>
            <li>
              <Link to="/privacy" style={{ color: 'var(--text-muted)', textDecoration: 'none', transition: 'color 0.15s ease' }}>Privacy Policy</Link>
            </li>
            <li>
              <Link to="/terms" style={{ color: 'var(--text-muted)', textDecoration: 'none', transition: 'color 0.15s ease' }}>Terms of Service</Link>
            </li>
            <li>
              <Link to="/profile" style={{ color: 'var(--text-muted)', textDecoration: 'none', transition: 'color 0.15s ease' }}>
                Account Profile
              </Link>
            </li>
          </ul>
        </div>

        {/* Column 3: Developer & Social */}
        <div>
          <h4 style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-main)', margin: '0 0 1rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Developer
          </h4>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: '0 0 0.85rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            Crafted with <Heart size={14} color="var(--error)" fill="var(--error)" /> by <strong>Dr Dhumketu</strong>
          </p>

          <a
            href="https://www.linkedin.com/in/keval-bambhaniya"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.45rem 0.85rem',
              borderRadius: '8px',
              backgroundColor: '#0A66C2',
              color: 'white',
              fontSize: '0.82rem',
              fontWeight: 600,
              textDecoration: 'none',
              transition: 'opacity 0.15s ease',
            }}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
              <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
            </svg>
            Connect on LinkedIn
          </a>
        </div>
      </div>

      {/* Bottom Bar: Copyright & Tech Badges */}
      <div
        className="container"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1rem',
          paddingTop: '1.5rem',
          color: 'var(--text-muted)',
          fontSize: '0.82rem',
        }}
      >
        <p style={{ margin: 0 }}>© 2026 Docter (Documenter). All rights reserved.</p>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <span>Supabase PostgreSQL</span>
          <span>•</span>
          <span>Backblaze B2</span>
          <span>•</span>
          <span>Groq AI</span>
          <span>•</span>
          <span>Pinecone Vector DB</span>
        </div>
      </div>
    </footer>
  );
};
