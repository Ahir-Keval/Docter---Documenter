import React, { useState, useRef } from 'react';
import { ZoomIn, ZoomOut, RotateCcw, Maximize2, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface ZoomableImageProps {
  src: string;
  alt: string;
  badgeText?: string;
  badgeBg?: string;
  badgeColor?: string;
  badgeBorder?: string;
}

export const ZoomableImage: React.FC<ZoomableImageProps> = ({
  src,
  alt,
  badgeText,
  badgeBg = '#E0E7FF',
  badgeColor = '#3730A3',
  badgeBorder = '#818CF8'
}) => {
  const [zoomLevel, setZoomLevel] = useState(1); // 1 = 100%, 1.25 = 125%, etc.
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [modalScale, setModalScale] = useState(1);
  const [isDragging, setIsDragging] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const dragStart = useRef({ x: 0, y: 0, scrollLeft: 0, scrollTop: 0 });

  const handleZoomIn = () => {
    setZoomLevel((z) => Math.min(2.5, roundZoom(z + 0.25)));
  };

  const handleZoomOut = () => {
    setZoomLevel((z) => Math.max(1, roundZoom(z - 0.25)));
  };

  const handleResetZoom = () => {
    setZoomLevel(1);
    if (scrollRef.current) {
      scrollRef.current.scrollLeft = 0;
      scrollRef.current.scrollTop = 0;
    }
  };

  const roundZoom = (val: number) => Math.round(val * 100) / 100;

  // Drag-to-pan implementation
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (zoomLevel <= 1 || !scrollRef.current) return;
    setIsDragging(true);
    dragStart.current = {
      x: e.clientX,
      y: e.clientY,
      scrollLeft: scrollRef.current.scrollLeft,
      scrollTop: scrollRef.current.scrollTop
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDragging || !scrollRef.current) return;
    const dx = e.clientX - dragStart.current.x;
    const dy = e.clientY - dragStart.current.y;
    scrollRef.current.scrollLeft = dragStart.current.scrollLeft - dx;
    scrollRef.current.scrollTop = dragStart.current.scrollTop - dy;
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  return (
    <>
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          userSelect: 'none'
        }}
      >
        {/* Badge Label */}
        {badgeText && (
          <div
            style={{
              position: 'absolute',
              top: '12px',
              left: '12px',
              zIndex: 15,
              fontSize: '0.8rem',
              fontWeight: 700,
              padding: '0.25rem 0.65rem',
              borderRadius: '4px',
              backgroundColor: badgeBg,
              color: badgeColor,
              border: `1px solid ${badgeBorder}`,
              boxShadow: '0 2px 4px rgba(0,0,0,0.08)',
              pointerEvents: 'none'
            }}
          >
            {badgeText}
          </div>
        )}

        {/* Scrollable Document Container */}
        <div
          ref={scrollRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          style={{
            width: '100%',
            maxHeight: '650px',
            overflow: zoomLevel > 1 ? 'auto' : 'hidden',
            cursor: zoomLevel > 1 ? (isDragging ? 'grabbing' : 'grab') : 'default',
            position: 'relative',
            borderRadius: '4px',
            display: 'flex',
            justifyContent: 'center'
          }}
        >
          <img
            src={src}
            alt={alt}
            style={{
              width: `${zoomLevel * 100}%`,
              maxWidth: zoomLevel === 1 ? '100%' : 'none',
              height: 'auto',
              display: 'block',
              transition: isDragging ? 'none' : 'width 0.2s ease-out'
            }}
          />
        </div>

        {/* Floating Bottom Control Toolbar */}
        <div
          style={{
            position: 'absolute',
            bottom: '16px',
            zIndex: 20,
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            padding: '0.35rem 0.75rem',
            borderRadius: '30px',
            backgroundColor: 'rgba(15, 23, 42, 0.85)',
            backdropFilter: 'blur(8px)',
            color: 'white',
            boxShadow: '0 8px 20px rgba(0, 0, 0, 0.25)',
            border: '1px solid rgba(255, 255, 255, 0.15)'
          }}
        >
          {/* Zoom Out Button */}
          <button
            onClick={handleZoomOut}
            disabled={zoomLevel <= 1}
            title="Zoom Out"
            style={{
              background: 'none',
              border: 'none',
              color: zoomLevel <= 1 ? 'rgba(255,255,255,0.3)' : 'white',
              cursor: zoomLevel <= 1 ? 'default' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              padding: '0.2rem'
            }}
          >
            <ZoomOut size={16} />
          </button>

          {/* Zoom Percentage */}
          <span style={{ fontSize: '0.8rem', fontWeight: 600, minWidth: '42px', textAlign: 'center' }}>
            {Math.round(zoomLevel * 100)}%
          </span>

          {/* Zoom In Button */}
          <button
            onClick={handleZoomIn}
            disabled={zoomLevel >= 2.5}
            title="Zoom In"
            style={{
              background: 'none',
              border: 'none',
              color: zoomLevel >= 2.5 ? 'rgba(255,255,255,0.3)' : 'white',
              cursor: zoomLevel >= 2.5 ? 'default' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              padding: '0.2rem'
            }}
          >
            <ZoomIn size={16} />
          </button>

          <div style={{ width: '1px', height: '14px', backgroundColor: 'rgba(255,255,255,0.2)', margin: '0 0.2rem' }} />

          {/* Reset Zoom */}
          {zoomLevel > 1 && (
            <button
              onClick={handleResetZoom}
              title="Reset Zoom"
              style={{
                background: 'none',
                border: 'none',
                color: 'white',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                padding: '0.2rem'
              }}
            >
              <RotateCcw size={15} />
            </button>
          )}

          {/* Fullscreen Button */}
          <button
            onClick={() => setIsFullscreen(true)}
            title="Fullscreen Modal"
            style={{
              background: 'none',
              border: 'none',
              color: 'white',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              padding: '0.2rem'
            }}
          >
            <Maximize2 size={15} />
          </button>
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
              backgroundColor: 'rgba(15, 23, 42, 0.92)',
              backdropFilter: 'blur(8px)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '2rem'
            }}
          >
            {/* Modal Controls Bar */}
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                position: 'absolute',
                top: '20px',
                right: '24px',
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                zIndex: 10000
              }}
            >
              <button
                className="btn btn-secondary"
                onClick={() => setModalScale((s) => Math.min(3, s + 0.25))}
                style={{ padding: '0.4rem 0.8rem', color: 'white', borderColor: 'rgba(255,255,255,0.2)', backgroundColor: 'rgba(255,255,255,0.1)' }}
              >
                + Zoom In
              </button>
              <button
                className="btn btn-secondary"
                onClick={() => setModalScale((s) => Math.max(0.5, s - 0.25))}
                style={{ padding: '0.4rem 0.8rem', color: 'white', borderColor: 'rgba(255,255,255,0.2)', backgroundColor: 'rgba(255,255,255,0.1)' }}
              >
                - Zoom Out
              </button>
              <button
                className="btn btn-secondary"
                onClick={() => setIsFullscreen(false)}
                style={{ padding: '0.4rem', borderRadius: '50%', color: 'white', backgroundColor: 'rgba(255,255,255,0.15)' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Lightbox Image Container */}
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                maxHeight: '90vh',
                maxWidth: '90vw',
                overflow: 'auto',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <img
                src={src}
                alt={alt}
                style={{
                  maxHeight: '85vh',
                  maxWidth: '85vw',
                  objectFit: 'contain',
                  transform: `scale(${modalScale})`,
                  transition: 'transform 0.2s ease',
                  boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
                  borderRadius: '6px'
                }}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
