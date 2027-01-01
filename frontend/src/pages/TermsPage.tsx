import React from 'react';
import { motion } from 'framer-motion';
import { FileCheck2, Copyright, AlertCircle } from 'lucide-react';

const TermsPage: React.FC = () => {
  const sections = [
    {
      icon: FileCheck2,
      title: 'Acceptable Use',
      desc: 'You may use DocTer to format, analyze, and export documents you own or have permission to process.',
    },
    {
      icon: Copyright,
      title: '100% Content Ownership',
      desc: 'You retain full ownership and copyright of all documents you upload, format, and download.',
    },
    {
      icon: AlertCircle,
      title: 'Service Availability',
      desc: 'DocTer is provided "as is" without warranties. Always review your formatted output in the preview before final submission.',
    },
  ];

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="container" style={{ maxWidth: '920px', padding: '2.5rem 1rem' }}>
      <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
        <span style={{ display: 'inline-block', padding: '0.3rem 0.85rem', borderRadius: '999px', backgroundColor: 'var(--bg-panel)', color: 'var(--accent)', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.75rem' }}>
          Legal
        </span>
        <h1 className="h1" style={{ marginBottom: '0.5rem' }}>Terms of Service</h1>
        <p className="text-muted" style={{ maxWidth: '560px', margin: '0 auto' }}>
          Simple, transparent terms for using DocTer. Last updated January 2027.
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.25rem' }}>
        {sections.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.title} className="card card-static" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              <div style={{ width: '38px', height: '38px', borderRadius: '10px', backgroundColor: 'var(--bg-panel)', color: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Icon size={20} />
              </div>
              <h3 className="h3" style={{ margin: 0 }}>{s.title}</h3>
              <p className="text-muted" style={{ margin: 0, fontSize: '0.9rem', lineHeight: 1.6 }}>{s.desc}</p>
            </div>
          );
        })}
      </div>
    </motion.div>
  );
};

export default TermsPage;
