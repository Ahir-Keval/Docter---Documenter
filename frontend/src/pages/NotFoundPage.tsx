import React from 'react';
import { Link } from 'react-router-dom';
import { FileQuestion, ArrowLeft } from 'lucide-react';

const NotFoundPage: React.FC = () => {
  return (
    <div className="container flex-center" style={{ minHeight: '70vh', flexDirection: 'column', textAlign: 'center', gap: '1rem' }}>
      <div style={{ padding: '1rem', borderRadius: '50%', backgroundColor: 'var(--bg-panel)', color: 'var(--accent)' }}>
        <FileQuestion size={44} strokeWidth={1.5} />
      </div>
      <h1 className="h1" style={{ margin: 0 }}>404 — Page Not Found</h1>
      <p className="text-muted" style={{ maxWidth: '420px', margin: 0 }}>
        The page you&apos;re looking for doesn&apos;t exist or has been moved.
      </p>
      <Link to="/" className="btn btn-primary" style={{ marginTop: '0.5rem', display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
        <ArrowLeft size={16} /> Back to Home
      </Link>
    </div>
  );
};

export default NotFoundPage;
