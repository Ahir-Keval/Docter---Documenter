import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ShieldCheck, Clock, KeyRound, UserCheck } from 'lucide-react';

const PrivacyPage: React.FC = () => {
  const sections = [
    {
      icon: ShieldCheck,
      title: 'Document Handling',
      desc: 'Uploaded DOCX files are processed solely to format, preview, and export your documents. We never sell, share, or train AI models on your uploaded content.',
    },
    {
      icon: Clock,
      title: '7-Day Auto-Purge',
      desc: 'Uploaded documents and generated outputs are automatically purged after 7 days, or immediately whenever you delete them from My Library.',
    },
    {
      icon: KeyRound,
      title: 'Private API Keys',
      desc: 'Any private LLM API keys you enter in Settings are stored locally in your browser and are never logged or persisted on our servers.',
    },
    {
      icon: UserCheck,
      title: 'Account & Deletion',
      desc: 'Your email, name, and avatar are used only for authentication and saving your document library. You can delete your account anytime from your Profile.',
      link: { to: '/profile', label: 'Manage Profile →' },
    },
  ];

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="container" style={{ maxWidth: '920px', padding: '2.5rem 1rem' }}>
      <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
        <span style={{ display: 'inline-block', padding: '0.3rem 0.85rem', borderRadius: '999px', backgroundColor: 'var(--bg-panel)', color: 'var(--accent)', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.75rem' }}>
          Privacy &amp; Security
        </span>
        <h1 className="h1" style={{ marginBottom: '0.5rem' }}>Privacy Policy</h1>
        <p className="text-muted" style={{ maxWidth: '560px', margin: '0 auto' }}>
          How DocTer handles your documents, API keys, and account data. Last updated January 2027.
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem' }}>
        {sections.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.title} className="card card-static" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              <div style={{ width: '38px', height: '38px', borderRadius: '10px', backgroundColor: 'var(--bg-panel)', color: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Icon size={20} />
              </div>
              <h3 className="h3" style={{ margin: 0 }}>{s.title}</h3>
              <p className="text-muted" style={{ margin: 0, fontSize: '0.9rem', lineHeight: 1.6 }}>{s.desc}</p>
              {s.link && (
                <Link to={s.link.to} style={{ color: 'var(--accent)', fontSize: '0.85rem', fontWeight: 600, marginTop: '0.25rem' }}>
                  {s.link.label}
                </Link>
              )}
            </div>
          );
        })}
      </div>
    </motion.div>
  );
};

export default PrivacyPage;
