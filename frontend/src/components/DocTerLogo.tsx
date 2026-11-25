import React, { useRef, useState } from 'react';
import { motion } from 'framer-motion';

interface DocTerLogoProps {
  size?: 'sm' | 'md' | 'lg';
  onEasterEggTrigger?: () => void;
}

export const DocTerLogo: React.FC<DocTerLogoProps> = ({ size = 'md', onEasterEggTrigger }) => {
  const [isHovered, setIsHovered] = useState(false);
  const [clickCount, setClickCount] = useState(0);
  const resetTimerRef = useRef<number | null>(null);

  const fontSize = size === 'lg' ? '1.75rem' : size === 'sm' ? '1.1rem' : '1.35rem';
  const markSize = size === 'lg' ? 34 : size === 'sm' ? 22 : 28;

  // Progressive scale animation on each click (1 -> 5)
  const clickScales = [1, 1.05, 1.11, 1.18, 1.26];
  const currentScale = clickCount > 0 ? clickScales[Math.min(clickCount, 4)] : isHovered ? 1.02 : 1;

  const handleClick = (e: React.MouseEvent) => {
    if (!onEasterEggTrigger) return;

    if (resetTimerRef.current) {
      window.clearTimeout(resetTimerRef.current);
    }

    const next = clickCount + 1;
    if (next >= 5) {
      e.preventDefault();
      setClickCount(0);
      onEasterEggTrigger();
      return;
    }

    // Keep user on current page while tapping out the 5-click combo after click 1
    if (next > 1) {
      e.preventDefault();
    }

    setClickCount(next);
    resetTimerRef.current = window.setTimeout(() => {
      setClickCount(0);
    }, 2200);
  };

  return (
    <motion.div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onClick={handleClick}
      animate={{ scale: currentScale }}
      transition={{ type: 'spring', stiffness: 450, damping: 18 }}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.55rem',
        cursor: 'pointer',
        userSelect: 'none',
        color: 'var(--primary)',
        transformOrigin: 'left center',
      }}
    >
      {/* Custom Editorial Folio & Aligning Typeset Mark */}
      <svg
        width={markSize}
        height={markSize}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        style={{ flexShrink: 0, overflow: 'visible' }}
      >
        {/* Outer folio sheet */}
        <rect
          x="4"
          y="3"
          width="24"
          height="26"
          rx="3"
          fill="var(--bg-card)"
          stroke="var(--primary)"
          strokeWidth="1.75"
        />

        {/* Editorial folded corner / registration mark */}
        <motion.path
          d="M21 3V9C21 9.55228 21.4477 10 22 10H28"
          stroke="var(--ink-warm)"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          animate={{ scale: isHovered ? 1.05 : 1 }}
          transition={{ duration: 0.25 }}
        />

        {/* Top header bar — Prussian Ink */}
        <motion.rect
          x="8.5"
          y="8.5"
          height="2.4"
          rx="1.2"
          fill="var(--accent)"
          initial={{ width: 9 }}
          animate={{ width: isHovered ? 10 : 9 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        />

        {/* Typeset lines: snap from uneven draft to justified editorial column on hover */}
        <motion.rect
          x="8.5"
          y="14"
          height="2"
          rx="1"
          fill="var(--primary)"
          initial={{ width: 11 }}
          animate={{ width: isHovered ? 15 : 11 }}
          transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
        />
        <motion.rect
          x="8.5"
          y="18.5"
          height="2"
          rx="1"
          fill="var(--primary)"
          initial={{ width: 15 }}
          animate={{ width: isHovered ? 15 : 15 }}
          transition={{ duration: 0.32, delay: 0.04, ease: [0.16, 1, 0.3, 1] }}
        />
        <motion.rect
          x="8.5"
          y="23"
          height="2"
          rx="1"
          fill="var(--text-muted)"
          initial={{ width: 8 }}
          animate={{ width: isHovered ? 12 : 8 }}
          transition={{ duration: 0.32, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
        />
      </svg>

      {/* Editorial Wordmark (expands DocTer -> Documenter on hover) */}
      <div style={{ display: 'inline-flex', flexDirection: 'column', lineHeight: 1 }}>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'baseline',
            fontSize,
            fontWeight: 800,
            letterSpacing: '-0.035em',
            fontFamily: 'var(--font-sans)',
          }}
        >
          <span style={{ color: 'var(--primary)' }}>Doc</span>

          <motion.span
            initial={{ width: 0, opacity: 0, scaleX: 0.5 }}
            animate={{
              width: isHovered ? 'auto' : 0,
              opacity: isHovered ? 1 : 0,
              scaleX: isHovered ? 1 : 0.5,
            }}
            transition={{
              duration: 0.4,
              ease: [0.16, 1, 0.3, 1],
            }}
            style={{
              overflow: 'hidden',
              display: 'inline-block',
              whiteSpace: 'nowrap',
              color: 'var(--primary)',
              transformOrigin: 'left center',
            }}
          >
            umen
          </motion.span>

          <span style={{ color: 'var(--accent)' }}>
            {isHovered ? 'ter' : 'Ter'}
          </span>
          <span
            style={{
              display: 'inline-block',
              width: '4px',
              height: '4px',
              borderRadius: '50%',
              backgroundColor: 'var(--ink-warm)',
              marginLeft: '2px',
              marginBottom: '2px',
            }}
          />
        </div>
        <motion.div
          initial={{ scaleX: 0.35, opacity: 0.5 }}
          animate={{
            scaleX: isHovered ? 1 : 0.35,
            opacity: isHovered ? 1 : 0.55,
          }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          style={{
            height: '1.5px',
            width: '100%',
            backgroundColor: 'var(--accent)',
            transformOrigin: 'left center',
            marginTop: '2px',
          }}
        />
      </div>
    </motion.div>
  );
};
