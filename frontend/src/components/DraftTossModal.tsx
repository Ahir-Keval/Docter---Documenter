import React, { useEffect, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, RotateCcw, Wind, Volume2, VolumeX, Trophy } from 'lucide-react';

interface DraftTossModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const CANVAS_W = 680;
const CANVAS_H = 400;
const FLOOR_Y = 352;
const BALL_RADIUS = 15;
const START_X = 115;
const START_Y = FLOOR_Y - BALL_RADIUS - 2;

const BASKET_LEFT = 502;
const BASKET_RIGHT = 592;
const BASKET_TOP = 240;
const BASKET_BOTTOM = FLOOR_Y;

const GRAVITY = 0.42;
const DRAG = 0.996;
const MAX_PULL = 135;
const POWER_SCALE = 0.165;

const BEST_SCORE_KEY = 'docter_draft_toss_best';

const DRAFT_SNIPPETS = ['*todo', 'draft', 'v1', 'fix!', 'raw', 'font?'];

export const DraftTossModal: React.FC<DraftTossModalProps> = ({ isOpen, onClose }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [best, setBest] = useState<number>(() => {
    try {
      return Number(localStorage.getItem(BEST_SCORE_KEY) || 0);
    } catch {
      return 0;
    }
  });
  const [windEnabled, setWindEnabled] = useState(false);
  const [windForce, setWindForce] = useState(0);
  const [muted, setMuted] = useState(false);
  const [banner, setBanner] = useState<{ text: string; tone: 'success' | 'warm' | 'muted' } | null>(null);
  const scoreRef = useRef(0);
  scoreRef.current = score;

  // Mutable physics state inside ref for 60fps loop
  const stateRef = useRef({
    ball: { x: START_X, y: START_Y, vx: 0, vy: 0, rot: 0, vrot: 0, active: false, scored: false, hitRim: false },
    aiming: false,
    pull: { x: START_X, y: START_Y },
    wind: 0,
    windLines: Array.from({ length: 7 }, (_, i) => ({
      x: (i * 110) % CANVAS_W,
      y: 45 + (i * 38) % 210,
      len: 28 + (i % 3) * 14,
      speed: 1.5 + (i % 3) * 0.7,
    })),
    particles: [] as { x: number; y: number; vx: number; vy: number; life: number; color: string }[],
    snippet: DRAFT_SNIPPETS[0],
    resetTimer: null as number | null,
  });

  const audioCtxRef = useRef<AudioContext | null>(null);

  const playSound = useCallback((type: 'toss' | 'rim' | 'swish' | 'miss') => {
    if (muted) return;
    try {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtxRef.current) audioCtxRef.current = new Ctx();
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') ctx.resume();

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      const now = ctx.currentTime;
      if (type === 'toss') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(190, now);
        osc.frequency.exponentialRampToValueAtTime(340, now + 0.08);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.start(now);
        osc.stop(now + 0.09);
      } else if (type === 'rim') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(280, now + 0.07);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        osc.start(now);
        osc.stop(now + 0.08);
      } else if (type === 'swish') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.setValueAtTime(660, now + 0.07);
        gain.gain.setValueAtTime(0.11, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.start(now);
        osc.stop(now + 0.22);
      } else {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(140, now);
        osc.frequency.exponentialRampToValueAtTime(90, now + 0.08);
        gain.gain.setValueAtTime(0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.start(now);
        osc.stop(now + 0.09);
      }
    } catch {
      // Ignore audio errors
    }
  }, [muted]);

  const rollWind = useCallback((enabled: boolean) => {
    if (!enabled) {
      stateRef.current.wind = 0;
      setWindForce(0);
      return;
    }
    const next = Number(((Math.random() - 0.5) * 4.2).toFixed(1));
    stateRef.current.wind = next;
    setWindForce(next);
  }, []);

  const resetBall = useCallback((nextWind = false) => {
    const s = stateRef.current;
    if (s.resetTimer) {
      window.clearTimeout(s.resetTimer);
      s.resetTimer = null;
    }
    s.ball = {
      x: START_X,
      y: START_Y,
      vx: 0,
      vy: 0,
      rot: Math.random() * Math.PI,
      vrot: 0,
      active: false,
      scored: false,
      hitRim: false,
    };
    s.aiming = false;
    s.pull = { x: START_X, y: START_Y };
    s.snippet = DRAFT_SNIPPETS[Math.floor(Math.random() * DRAFT_SNIPPETS.length)];
    if (nextWind && windEnabled) {
      rollWind(true);
    }
  }, [windEnabled, rollWind]);

  const toggleWind = () => {
    const next = !windEnabled;
    setWindEnabled(next);
    rollWind(next);
  };

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  // Reset ball when modal opens
  useEffect(() => {
    if (isOpen) {
      resetBall(false);
      setBanner(null);
    }
  }, [isOpen, resetBall]);

  // Main physics + render loop
  useEffect(() => {
    if (!isOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = CANVAS_W * dpr;
    canvas.height = CANVAS_H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let rafId = 0;

    const spawnInkBurst = (x: number, y: number, color: string) => {
      for (let i = 0; i < 14; i++) {
        const angle = (Math.PI * 2 * i) / 14 + Math.random() * 0.3;
        const spd = 1.6 + Math.random() * 3.2;
        stateRef.current.particles.push({
          x,
          y,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd - 1.5,
          life: 1,
          color,
        });
      }
    };

    const scheduleReset = (scored: boolean) => {
      const s = stateRef.current;
      if (s.resetTimer) return;
      s.resetTimer = window.setTimeout(() => {
        s.resetTimer = null;
        resetBall(scored);
      }, 850);
    };

    const stepPhysics = () => {
      const s = stateRef.current;
      const b = s.ball;

      // Update particles
      s.particles = s.particles.filter((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.14;
        p.life -= 0.032;
        return p.life > 0;
      });

      // Update wind streaks
      if (Math.abs(s.wind) > 0.05) {
        s.windLines.forEach((wl) => {
          wl.x += s.wind * wl.speed;
          if (wl.x > CANVAS_W + 40) wl.x = -40;
          if (wl.x < -40) wl.x = CANVAS_W + 40;
        });
      }

      if (!b.active) return;

      const prevY = b.y;
      b.vx = (b.vx + s.wind * 0.018) * DRAG;
      b.vy = (b.vy + GRAVITY) * DRAG;
      b.x += b.vx;
      b.y += b.vy;
      b.rot += b.vrot;

      // Rim collisions (left and right rim posts)
      const rimPoints = [
        { x: BASKET_LEFT, y: BASKET_TOP },
        { x: BASKET_RIGHT, y: BASKET_TOP },
      ];
      for (const rp of rimPoints) {
        const dx = b.x - rp.x;
        const dy = b.y - rp.y;
        const dist = Math.hypot(dx, dy);
        const minDist = BALL_RADIUS + 4;
        if (dist < minDist && dist > 0.001) {
          const nx = dx / dist;
          const ny = dy / dist;
          b.x = rp.x + nx * minDist;
          b.y = rp.y + ny * minDist;
          const dot = b.vx * nx + b.vy * ny;
          if (dot < 0) {
            b.vx = (b.vx - 2 * dot * nx) * 0.62;
            b.vy = (b.vy - 2 * dot * ny) * 0.62;
            b.vrot = (Math.random() - 0.5) * 0.25;
            b.hitRim = true;
            playSound('rim');
          }
        }
      }

      // Basket side wall collisions when below rim
      if (b.y > BASKET_TOP + 6 && b.y < BASKET_BOTTOM) {
        const t = (b.y - BASKET_TOP) / (BASKET_BOTTOM - BASKET_TOP);
        const wallLeft = BASKET_LEFT + t * 10;
        const wallRight = BASKET_RIGHT - t * 10;

        // Inside basket bounds -> keep inside
        if (b.scored || (b.x > wallLeft && b.x < wallRight)) {
          if (b.x - BALL_RADIUS < wallLeft) {
            b.x = wallLeft + BALL_RADIUS;
            b.vx = Math.abs(b.vx) * 0.45;
          } else if (b.x + BALL_RADIUS > wallRight) {
            b.x = wallRight - BALL_RADIUS;
            b.vx = -Math.abs(b.vx) * 0.45;
          }
        } else {
          // Outside hitting outer basket wall
          if (b.x < wallLeft && b.x + BALL_RADIUS > wallLeft) {
            b.x = wallLeft - BALL_RADIUS;
            b.vx = -Math.abs(b.vx) * 0.5;
            b.hitRim = true;
            playSound('rim');
          } else if (b.x > wallRight && b.x - BALL_RADIUS < wallRight) {
            b.x = wallRight + BALL_RADIUS;
            b.vx = Math.abs(b.vx) * 0.5;
            b.hitRim = true;
            playSound('rim');
          }
        }
      }

      // Score detection: crossing rim plane downward inside opening
      if (
        !b.scored &&
        prevY <= BASKET_TOP + 6 &&
        b.y > BASKET_TOP + 6 &&
        b.vy > 0 &&
        b.x > BASKET_LEFT + 6 &&
        b.x < BASKET_RIGHT - 6
      ) {
        b.scored = true;
        playSound('swish');
        const pts = b.hitRim ? 1 : 2;
        spawnInkBurst((BASKET_LEFT + BASKET_RIGHT) / 2, BASKET_TOP + 10, b.hitRim ? '#1E3A5F' : '#2D5A43');
        setBanner({ text: b.hitRim ? 'BANKED IN +1' : 'CLEAN SWISH +2', tone: b.hitRim ? 'warm' : 'success' });

        setScore((prev) => {
          const next = prev + pts;
          setBest((prevBest) => {
            const updatedBest = Math.max(prevBest, next);
            try {
              localStorage.setItem(BEST_SCORE_KEY, String(updatedBest));
            } catch {
              // ignore
            }
            return updatedBest;
          });
          return next;
        });
        setStreak((prev) => prev + 1);
        scheduleReset(true);
      }

      // Floor collision
      if (b.y + BALL_RADIUS >= FLOOR_Y) {
        b.y = FLOOR_Y - BALL_RADIUS;
        if (Math.abs(b.vy) > 1.8) {
          b.vy = -b.vy * 0.42;
          b.vx *= 0.82;
          b.vrot *= 0.7;
        } else {
          b.vy = 0;
          b.vx *= 0.86;
          b.vrot *= 0.8;
        }

        if (!b.scored && Math.abs(b.vx) < 0.25 && Math.abs(b.vy) < 0.25) {
          setStreak(0);
          setBanner({ text: 'OFF TARGET', tone: 'muted' });
          playSound('miss');
          b.active = false;
          scheduleReset(false);
        } else if (b.scored && Math.abs(b.vx) < 0.25 && Math.abs(b.vy) < 0.25) {
          b.active = false;
        }
      }

      // Out of bounds
      if (b.x > CANVAS_W + 60 || b.x < -60) {
        if (!b.scored) {
          setStreak(0);
          setBanner({ text: 'OUT OF BOUNDS', tone: 'muted' });
        }
        b.active = false;
        scheduleReset(false);
      }
    };

    const drawPaperBall = (x: number, y: number, rot: number, snippet: string) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);

      // Soft drop shadow
      ctx.beginPath();
      ctx.arc(1.5, 2.5, BALL_RADIUS, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(20, 20, 19, 0.14)';
      ctx.fill();

      // Crumpled polygon silhouette
      ctx.beginPath();
      const lobes = 10;
      for (let i = 0; i <= lobes; i++) {
        const ang = (i / lobes) * Math.PI * 2;
        const r = BALL_RADIUS + (i % 2 === 0 ? 1.2 : -1.4);
        const px = Math.cos(ang) * r;
        const py = Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = '#F7F5F0';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#141413';
      ctx.stroke();

      // Crumple crease lines
      ctx.beginPath();
      ctx.moveTo(-8, -5);
      ctx.lineTo(2, 1);
      ctx.lineTo(9, -4);
      ctx.moveTo(-6, 6);
      ctx.lineTo(4, 2);
      ctx.lineTo(7, 8);
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#9E998E';
      ctx.stroke();

      // Tiny ink snippet
      ctx.fillStyle = '#1E3A5F';
      ctx.font = '600 6.5px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(snippet, 0, -4);

      ctx.restore();
    };

    const draw = () => {
      const s = stateRef.current;

      // Archival drafting paper background
      ctx.fillStyle = '#F7F5F0';
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Subtle dot grid
      ctx.fillStyle = '#D6D0C4';
      for (let gx = 20; gx < CANVAS_W; gx += 24) {
        for (let gy = 20; gy < FLOOR_Y; gy += 24) {
          ctx.fillRect(gx, gy, 1.2, 1.2);
        }
      }

      // Wind streaks
      if (Math.abs(s.wind) > 0.05) {
        ctx.save();
        ctx.strokeStyle = 'rgba(30, 58, 95, 0.22)';
        ctx.lineWidth = 1.2;
        s.windLines.forEach((wl) => {
          ctx.beginPath();
          ctx.moveTo(wl.x, wl.y);
          ctx.lineTo(wl.x + wl.len * Math.sign(s.wind), wl.y);
          ctx.stroke();
        });
        ctx.restore();
      }

      // Desk surface line
      ctx.fillStyle = '#EFECE6';
      ctx.fillRect(0, FLOOR_Y, CANVAS_W, CANVAS_H - FLOOR_Y);
      ctx.beginPath();
      ctx.moveTo(0, FLOOR_Y);
      ctx.lineTo(CANVAS_W, FLOOR_Y);
      ctx.strokeStyle = '#141413';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Launch pad tick mark
      ctx.strokeStyle = '#9E998E';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(START_X - 20, FLOOR_Y + 8);
      ctx.lineTo(START_X + 20, FLOOR_Y + 8);
      ctx.stroke();

      // Trajectory preview while aiming
      if (s.aiming && !s.ball.active) {
        const vx0 = (START_X - s.pull.x) * POWER_SCALE;
        const vy0 = (START_Y - s.pull.y) * POWER_SCALE;

        // Slingshot band
        ctx.beginPath();
        ctx.moveTo(START_X, START_Y);
        ctx.lineTo(s.pull.x, s.pull.y);
        ctx.strokeStyle = '#9A4A24';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.setLineDash([]);

        // Predicted arc dots
        let px = START_X;
        let py = START_Y;
        let pvx = vx0;
        let pvy = vy0;
        for (let step = 1; step <= 26; step++) {
          pvx = (pvx + s.wind * 0.018) * DRAG;
          pvy = (pvy + GRAVITY) * DRAG;
          px += pvx;
          py += pvy;
          if (step % 2 === 0 && py < FLOOR_Y) {
            ctx.beginPath();
            ctx.arc(px, py, 2.2, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(30, 58, 95, ${Math.max(0.15, 0.7 - step * 0.02)})`;
            ctx.fill();
          }
        }
      }

      // Draw paper ball (behind front basket mesh if inside basket)
      drawPaperBall(s.ball.x, s.ball.y, s.ball.rot, s.snippet);

      // Wire wastebasket (drawn over ball bottom for depth)
      ctx.save();
      const bBotLeft = BASKET_LEFT + 10;
      const bBotRight = BASKET_RIGHT - 10;

      // Subtle translucent basket interior
      ctx.beginPath();
      ctx.moveTo(BASKET_LEFT, BASKET_TOP);
      ctx.lineTo(bBotLeft, BASKET_BOTTOM);
      ctx.lineTo(bBotRight, BASKET_BOTTOM);
      ctx.lineTo(BASKET_RIGHT, BASKET_TOP);
      ctx.closePath();
      ctx.fillStyle = 'rgba(239, 236, 230, 0.45)';
      ctx.fill();

      // Wire mesh ribs
      ctx.strokeStyle = '#3D3B37';
      ctx.lineWidth = 1.2;
      for (let i = 1; i <= 4; i++) {
        const f = i / 5;
        const tx = BASKET_LEFT + (BASKET_RIGHT - BASKET_LEFT) * f;
        const bx = bBotLeft + (bBotRight - bBotLeft) * f;
        ctx.beginPath();
        ctx.moveTo(tx, BASKET_TOP);
        ctx.lineTo(bx, BASKET_BOTTOM);
        ctx.stroke();
      }
      for (let j = 1; j <= 3; j++) {
        const f = j / 4;
        const ly = BASKET_TOP + (BASKET_BOTTOM - BASKET_TOP) * f;
        const lx = BASKET_LEFT + 10 * f;
        const rx = BASKET_RIGHT - 10 * f;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(rx, ly);
        ctx.stroke();
      }

      // Outer basket frame & rim
      ctx.beginPath();
      ctx.moveTo(BASKET_LEFT, BASKET_TOP);
      ctx.lineTo(bBotLeft, BASKET_BOTTOM);
      ctx.lineTo(bBotRight, BASKET_BOTTOM);
      ctx.lineTo(BASKET_RIGHT, BASKET_TOP);
      ctx.strokeStyle = '#141413';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Top rim bar
      ctx.beginPath();
      ctx.moveTo(BASKET_LEFT - 3, BASKET_TOP);
      ctx.lineTo(BASKET_RIGHT + 3, BASKET_TOP);
      ctx.strokeStyle = '#9A4A24';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();

      // Ink burst particles
      s.particles.forEach((p) => {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // Helper hint when idle
      if (!s.ball.active && !s.aiming && scoreRef.current === 0) {
        ctx.fillStyle = '#6F6C65';
        ctx.font = '600 11px monospace';
        ctx.textAlign = 'left';
        ctx.fillText('DRAG BACK FROM PAPER BALL & RELEASE TO TOSS', 24, 32);
      }
    };

    const loop = () => {
      stepPhysics();
      draw();
      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (stateRef.current.resetTimer) {
        window.clearTimeout(stateRef.current.resetTimer);
        stateRef.current.resetTimer = null;
      }
    };
  }, [isOpen, playSound, resetBall]);

  const getCanvasPoint = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: START_X, y: START_Y };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * CANVAS_W,
      y: ((clientY - rect.top) / rect.height) * CANVAS_H,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (s.ball.active) return;
    const pt = getCanvasPoint(e.clientX, e.clientY);
    // Allow grabbing anywhere on the left half of the desk
    if (pt.x < CANVAS_W * 0.55) {
      e.currentTarget.setPointerCapture(e.pointerId);
      s.aiming = true;
      updatePull(pt);
    }
  };

  const updatePull = (pt: { x: number; y: number }) => {
    const s = stateRef.current;
    const dx = pt.x - START_X;
    const dy = pt.y - START_Y;
    const dist = Math.hypot(dx, dy);
    if (dist > MAX_PULL) {
      s.pull = {
        x: START_X + (dx / dist) * MAX_PULL,
        y: START_Y + (dy / dist) * MAX_PULL,
      };
    } else {
      s.pull = pt;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (!s.aiming) return;
    updatePull(getCanvasPoint(e.clientX, e.clientY));
  };

  const handlePointerUp = () => {
    const s = stateRef.current;
    if (!s.aiming) return;
    s.aiming = false;
    const dx = START_X - s.pull.x;
    const dy = START_Y - s.pull.y;
    if (Math.hypot(dx, dy) < 10) {
      s.pull = { x: START_X, y: START_Y };
      return;
    }
    s.ball.vx = dx * POWER_SCALE;
    s.ball.vy = dy * POWER_SCALE;
    s.ball.vrot = (Math.random() - 0.5) * 0.25;
    s.ball.active = true;
    setBanner(null);
    playSound('toss');
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(20, 20, 19, 0.65)',
            backdropFilter: 'blur(4px)',
            zIndex: 1200,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
        >
          <motion.div
            initial={{ scale: 0.94, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.94, opacity: 0, y: 12 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '720px',
              backgroundColor: 'var(--bg-card)',
              border: '1px solid var(--border-strong)',
              borderRadius: '10px',
              boxShadow: 'var(--shadow-lg)',
              overflow: 'hidden',
            }}
          >
            {/* Header Bar */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0.85rem 1.15rem',
                borderBottom: '1px solid var(--border)',
                backgroundColor: 'var(--bg-panel)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    padding: '0.2rem 0.5rem',
                    borderRadius: '4px',
                    backgroundColor: 'var(--ink-warm-subtle)',
                    color: 'var(--ink-warm)',
                    border: '1px solid var(--border-strong)',
                    letterSpacing: '0.05em',
                  }}
                >
                  EASTER EGG
                </span>
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: 'var(--primary)' }}>
                  Draft Toss — Desk Fidget
                </h3>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <button
                  onClick={toggleWind}
                  className="btn btn-secondary"
                  style={{
                    padding: '0.35rem 0.65rem',
                    fontSize: '0.75rem',
                    gap: '0.35rem',
                    borderColor: windEnabled ? 'var(--accent)' : 'var(--border)',
                    color: windEnabled ? 'var(--accent)' : 'var(--text-main)',
                  }}
                  title="Toggle Desk Fan Wind"
                >
                  <Wind size={14} />
                  {windEnabled ? `Wind ${windForce >= 0 ? '+' : ''}${windForce}` : 'Wind Off'}
                </button>

                <button
                  onClick={() => setMuted((m) => !m)}
                  className="btn btn-secondary"
                  style={{ padding: '0.35rem 0.5rem' }}
                  title={muted ? 'Unmute Sound' : 'Mute Sound'}
                >
                  {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                </button>

                <button
                  onClick={() => resetBall(false)}
                  className="btn btn-secondary"
                  style={{ padding: '0.35rem 0.5rem' }}
                  title="Reset Paper Ball"
                >
                  <RotateCcw size={14} />
                </button>

                <button
                  onClick={onClose}
                  className="btn btn-secondary"
                  style={{ padding: '0.35rem 0.5rem' }}
                  title="Close (Esc)"
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            {/* Scoreboard Strip */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0.55rem 1.15rem',
                borderBottom: '1px solid var(--border)',
                fontFamily: 'var(--font-mono)',
                fontSize: '0.78rem',
              }}
            >
              <div style={{ display: 'flex', gap: '1.25rem', alignItems: 'center' }}>
                <span>
                  SCORE: <strong style={{ color: 'var(--primary)' }}>{score}</strong>
                </span>
                <span>
                  STREAK: <strong style={{ color: 'var(--accent)' }}>{streak}</strong>
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                  <Trophy size={13} color="var(--ink-warm)" />
                  BEST: <strong style={{ color: 'var(--ink-warm)' }}>{best}</strong>
                </span>
              </div>

              {banner && (
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    padding: '0.15rem 0.5rem',
                    borderRadius: '4px',
                    backgroundColor:
                      banner.tone === 'success'
                        ? 'var(--success-subtle)'
                        : banner.tone === 'warm'
                        ? 'var(--accent-subtle)'
                        : 'var(--bg-panel)',
                    color:
                      banner.tone === 'success'
                        ? 'var(--success)'
                        : banner.tone === 'warm'
                        ? 'var(--accent)'
                        : 'var(--text-muted)',
                    border: '1px solid var(--border)',
                  }}
                >
                  {banner.text}
                </span>
              )}
            </div>

            {/* Physics Canvas */}
            <div style={{ padding: '0.75rem', backgroundColor: 'var(--bg-main)' }}>
              <canvas
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                style={{
                  width: '100%',
                  height: 'auto',
                  display: 'block',
                  borderRadius: '6px',
                  border: '1px solid var(--border-strong)',
                  cursor: 'grab',
                  touchAction: 'none',
                }}
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
