import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';

export type UiThemeMode = 'dark' | 'light';

export interface BackdropPalette {
  darkGradient: string;
  lightGradient: string;
  orb1: string;
  orb2: string;
  orb3: string;
  particleRgbDark: string;
  particleRgbLight: string;
}

interface AnimatedBackdropProps {
  palette: BackdropPalette;
  mode: UiThemeMode;
  reducedMotion: boolean;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
}

/**
 * Layered Aurora Mesh + 3 Slow-Drifting Luminous Orbs + Pointer-Reactive Ambient Particle Grid.
 * Cleanly adapts to Dark & Warm Editorial Daylight Light mode, and respects Reduced Motion.
 */
export function AnimatedBackdrop({ palette, mode, reducedMotion }: AnimatedBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    const pointer = { x: -9999, y: -9999 };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const sparkCount = Math.min(44, Math.max(22, Math.floor((width * height) / 36000)));
    const sparks: Spark[] = Array.from({ length: sparkCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.32,
      vy: -0.12 - Math.random() * 0.25,
      r: 1.2 + Math.random() * 2.1,
      alpha: 0.2 + Math.random() * 0.45,
    }));

    const onMove = (e: MouseEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
    };
    const onLeave = () => {
      pointer.x = -9999;
      pointer.y = -9999;
    };

    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', onMove, { passive: true });
    window.addEventListener('mouseleave', onLeave);

    const rgb = mode === 'dark' ? palette.particleRgbDark : palette.particleRgbLight;

    const drawFrame = () => {
      ctx.clearRect(0, 0, width, height);

      // Subtle interactive dot grid near pointer
      const spacing = 46;
      const baseDotAlpha = mode === 'dark' ? 0.055 : 0.075;
      for (let gx = spacing / 2; gx < width; gx += spacing) {
        for (let gy = spacing / 2; gy < height; gy += spacing) {
          const dx = gx - pointer.x;
          const dy = gy - pointer.y;
          const dist = Math.hypot(dx, dy);
          const boost = dist < 170 ? (1 - dist / 170) * 0.28 : 0;
          if (boost > 0.01 || ((gx / spacing) | 0) % 2 === 0) {
            ctx.fillStyle = `rgba(${rgb}, ${baseDotAlpha + boost})`;
            ctx.beginPath();
            ctx.arc(gx, gy, boost > 0.02 ? 1.8 : 1.0, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Floating luminous ambient sparks
      for (const s of sparks) {
        if (!reducedMotion) {
          s.x += s.vx;
          s.y += s.vy;
          // Gentle pointer repulsion/swirl
          const dx = s.x - pointer.x;
          const dy = s.y - pointer.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 1 && dist < 130) {
            s.x += (dx / dist) * 0.65;
            s.y += (dy / dist) * 0.65;
          }
          if (s.y < -12) {
            s.y = height + 12;
            s.x = Math.random() * width;
          }
          if (s.x < -12) s.x = width + 12;
          if (s.x > width + 12) s.x = -12;
        }

        ctx.fillStyle = `rgba(${rgb}, ${mode === 'dark' ? s.alpha : s.alpha * 0.7})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reducedMotion) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    drawFrame();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseleave', onLeave);
    };
  }, [mode, palette.particleRgbDark, palette.particleRgbLight, reducedMotion]);

  const orbOpacity = mode === 'dark' ? 0.34 : 0.28;

  return (
    <div className="pointer-events-none fixed inset-0 -z-20 overflow-hidden transition-colors duration-500">
      {/* Base per-slide radial mesh */}
      <div
        className="absolute inset-0 transition-all duration-700"
        style={{ background: mode === 'dark' ? palette.darkGradient : palette.lightGradient }}
      />

      {/* Floating Aurora Orbs */}
      <motion.div
        animate={
          reducedMotion
            ? undefined
            : { x: [0, 70, -40, 0], y: [0, -45, 50, 0], scale: [1, 1.14, 0.94, 1] }
        }
        transition={{ duration: 16, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute -top-36 left-[12%] h-[420px] w-[420px] rounded-full blur-[125px]"
        style={{ background: palette.orb1, opacity: orbOpacity }}
      />
      <motion.div
        animate={
          reducedMotion
            ? undefined
            : { x: [0, -65, 55, 0], y: [0, 55, -35, 0], scale: [1, 0.92, 1.16, 1] }
        }
        transition={{ duration: 20, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute top-[28%] right-[6%] h-[390px] w-[390px] rounded-full blur-[130px]"
        style={{ background: palette.orb2, opacity: orbOpacity * 0.9 }}
      />
      <motion.div
        animate={
          reducedMotion
            ? undefined
            : { x: [0, 45, -55, 0], y: [0, -35, 30, 0], scale: [1, 1.1, 0.95, 1] }
        }
        transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute -bottom-32 left-[35%] h-[360px] w-[460px] rounded-full blur-[135px]"
        style={{ background: palette.orb3, opacity: orbOpacity * 0.85 }}
      />

      {/* Interactive Dot-Grid + Floating Sparks Canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      {/* Subtle tactile grain */}
      <div className="grain-overlay absolute inset-0" />
    </div>
  );
}
