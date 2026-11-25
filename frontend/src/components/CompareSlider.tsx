import React, { useState, useRef } from 'react';
import { ChevronsLeftRight, Maximize2, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface CompareSliderProps {
  originalSrc: string;
  formattedSrc: string;
  originalLabel?: string;
  formattedLabel?: string;
}

export const CompareSlider: React.FC<CompareSliderProps> = ({
  originalSrc,
  formattedSrc,
  originalLabel = '📜 Original Draft (Before)',
  formattedLabel = '✨ Formatted Result (After)'
}) => {
  const [sliderPos, setSliderPos] = useState(50); // percentage 0 - 100
  const [isDragging, setIsDragging] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  
  const containerRef = useRef<HTMLDivElement>(null);

  const handleMove = (clientX: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = clientX - rect.left;
    const percent = Math.max(0, Math.min(100, (x / rect.width) * 100));
    setSliderPos(percent);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length > 0) {
      handleMove(e.touches[0].clientX);
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isDragging) {
      handleMove(e.clientX);
    }
  };

  return (
    <>
      <div
        ref={containerRef}
        onMouseDown={(e) => {
          setIsDragging(true);
          handleMove(e.clientX);
        }}
        onMouseUp={() => setIsDragging(false)}
        onMouseLeave={() => setIsDragging(false)}
        onMouseMove={handleMouseMove}
        onTouchMove={handleTouchMove}
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: '850px',
          backgroundColor: 'white',
          boxShadow: 'var(--shadow-lg)',
          borderRadius: '8px',
          overflow: 'hidden',
          userSelect: 'none',
          cursor: 'ew-resize',
          margin: '0 auto'
        }}
      >
        {/* Top Badges */}
        <div
          style={{
            position: 'absolute',
            top: '12px',
            left: '12px',
            zIndex: 15,
            fontSize: '0.75rem',
            fontFamily: 'var(--font-mono)',
            fontWeight: 600,
            letterSpacing: '0.04em',
            textTransform: 'uppercase',
            padding: '0.25rem 0.65rem',
            borderRadius: '4px',
            backgroundColor: 'var(--bg-card)',
            color: 'var(--warning)',
            border: '1px solid var(--border-strong)',
            boxShadow: 'var(--shadow-sm)',
            pointerEvents: 'none'
          }}
        >
          {originalLabel}
        </div>

        <div
          style={{
            position: 'absolute',
            top: '12px',
            right: '12px',
            zIndex: 15,
            fontSize: '0.75rem',
            fontFamily: 'var(--font-mono)',
            fontWeight: 600,
            letterSpacing: '0.04em',
            textTransform: 'uppercase',
            padding: '0.25rem 0.65rem',
            borderRadius: '4px',
            backgroundColor: 'var(--bg-card)',
            color: 'var(--success)',
            border: '1px solid var(--border-strong)',
            boxShadow: 'var(--shadow-sm)',
            pointerEvents: 'none'
          }}
        >
          {formattedLabel}
        </div>

        {/* Fullscreen Trigger */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            setIsFullscreen(true);
          }}
          title="Fullscreen View"
          style={{
            position: 'absolute',
            bottom: '12px',
            right: '12px',
            zIndex: 15,
            backgroundColor: 'rgba(15, 23, 42, 0.75)',
            color: 'white',
            border: 'none',
            borderRadius: '4px',
            padding: '0.4rem',
            cursor: 'pointer',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center'
          }}
        >
          <Maximize2 size={16} />
        </button>

        {/* Bottom Instruction Bar */}
        <div
          style={{
            position: 'absolute',
            bottom: '12px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 15,
            backgroundColor: 'rgba(15, 23, 42, 0.8)',
            color: 'white',
            padding: '0.35rem 0.85rem',
            borderRadius: '20px',
            fontSize: '0.75rem',
            fontWeight: 600,
            backdropFilter: 'blur(4px)',
            pointerEvents: 'none',
            boxShadow: '0 4px 12px rgba(0,0,0,0.2)'
          }}
        >
          ↔️ Drag handle left or right to compare Before vs After
        </div>

        {/* Layer 1: Formatted (After) Document (Bottom Base) */}
        <img
          src={formattedSrc}
          alt="Formatted Document"
          style={{
            width: '100%',
            height: 'auto',
            display: 'block'
          }}
        />

        {/* Layer 2: Original (Before) Document (Top Layer, Clipped) */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            bottom: 0,
            width: '100%',
            overflow: 'hidden',
            clipPath: `inset(0 ${100 - sliderPos}% 0 0)`
          }}
        >
          <img
            src={originalSrc}
            alt="Original Document"
            style={{
              width: '100%',
              height: 'auto',
              display: 'block'
            }}
          />
        </div>

        {/* Vertical Divider Curtain Line & Drag Handle */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: `${sliderPos}%`,
            width: '3px',
            backgroundColor: 'var(--accent)',
            boxShadow: '0 0 10px rgba(0,0,0,0.4)',
            zIndex: 10,
            transform: 'translateX(-50%)',
            pointerEvents: 'none'
          }}
        >
          {/* Centered Circle Drag Badge */}
          <div
            style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              width: '40px',
              height: '40px',
              borderRadius: '50%',
              backgroundColor: 'var(--accent)',
              color: 'white',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
              border: '2px solid white'
            }}
          >
            <ChevronsLeftRight size={20} />
          </div>
        </div>
      </div>

      {/* Fullscreen Lightbox Modal */}
      <AnimatePresence>
        {isFullscreen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsFullscreen(false)}
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              zIndex: 9999,
              backgroundColor: 'rgba(15, 23, 42, 0.94)',
              backdropFilter: 'blur(8px)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '2rem'
            }}
          >
            <button
              onClick={() => setIsFullscreen(false)}
              style={{
                position: 'absolute',
                top: '20px',
                right: '24px',
                padding: '0.5rem',
                borderRadius: '50%',
                backgroundColor: 'rgba(255,255,255,0.15)',
                color: 'white',
                border: 'none',
                cursor: 'pointer'
              }}
            >
              <X size={24} />
            </button>

            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                width: '100%',
                maxWidth: '1100px',
                maxHeight: '90vh',
                overflow: 'auto'
              }}
            >
              <CompareSlider
                originalSrc={originalSrc}
                formattedSrc={formattedSrc}
                originalLabel={originalLabel}
                formattedLabel={formattedLabel}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
