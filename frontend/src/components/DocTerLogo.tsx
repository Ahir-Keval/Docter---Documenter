import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { FileText } from 'lucide-react';

interface DocTerLogoProps {
  size?: 'sm' | 'md' | 'lg';
}

export const DocTerLogo: React.FC<DocTerLogoProps> = ({ size = 'md' }) => {
  const [isHovered, setIsHovered] = useState(false);

  const fontSize = size === 'lg' ? '1.85rem' : size === 'sm' ? '1.15rem' : '1.4rem';
  const iconSize = size === 'lg' ? 32 : size === 'sm' ? 20 : 26;

  // Single unified color for the entire brand name
  const brandColor = 'var(--primary, #0F172A)';
  const accentColor = 'var(--accent, #2563EB)';

  return (
    <motion.div 
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      animate={{ scale: isHovered ? 1.03 : 1 }}
      transition={{ type: 'spring', stiffness: 400, damping: 25 }}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.45rem',
        cursor: 'pointer',
        fontWeight: 800,
        fontSize,
        letterSpacing: '-0.03em',
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
        userSelect: 'none',
        color: brandColor,
      }}
    >
      {/* Icon with smooth pop + tilt on hover */}
      <motion.div
        animate={{ 
          rotate: isHovered ? [0, -12, 12, 0] : 0,
          scale: isHovered ? 1.12 : 1,
        }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
        style={{ display: 'flex', alignItems: 'center' }}
      >
        <FileText size={iconSize} color={accentColor} />
      </motion.div>

      {/* Brand Text Container */}
      <div style={{ display: 'inline-flex', alignItems: 'center', color: brandColor }}>
        <span>Doc</span>

        {/* Smoothly expanding 'umen' */}
        <motion.span
          initial={{ width: 0, opacity: 0, scaleX: 0.5 }}
          animate={{
            width: isHovered ? 'auto' : 0,
            opacity: isHovered ? 1 : 0,
            scaleX: isHovered ? 1 : 0.5,
          }}
          transition={{ 
            duration: 0.4, 
            ease: [0.16, 1, 0.3, 1], // Custom smooth cubic-bezier curve
          }}
          style={{
            overflow: 'hidden',
            display: 'inline-block',
            whiteSpace: 'nowrap',
            color: brandColor,
            transformOrigin: 'left center',
          }}
        >
          umen
        </motion.span>

        <span>ter</span>
      </div>
    </motion.div>
  );
};
