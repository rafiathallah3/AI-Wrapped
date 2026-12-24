import { useEffect, useRef } from 'react';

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
  slideIndex?: number;
}

function parseRgb(rgbStr: string): [number, number, number] {
  const parts = rgbStr.split(',').map((s) => Number(s.trim()));
  return [parts[0] || 52, parts[1] || 211, parts[2] || 153];
}

/**
 * Topographic Telemetry Field — a persistent, living contour-line terrain
 * with architectural survey ticks (+) and pointer-reactive elevation ripples.
 * Smoothly morphs color and contour phase across slides; respects reducedMotion.
 */
export function AnimatedBackdrop({
  palette,
  mode,
  reducedMotion,
  slideIndex = 0,
}: AnimatedBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const targetRgbRef = useRef<[number, number, number]>(
    parseRgb(mode === 'dark' ? palette.particleRgbDark : palette.particleRgbLight),
  );
  const targetPhaseRef = useRef(slideIndex * 0.55);
  const modeRef = useRef<UiThemeMode>(mode);

  useEffect(() => {
    targetRgbRef.current = parseRgb(
      mode === 'dark' ? palette.particleRgbDark : palette.particleRgbLight,
    );
    modeRef.current = mode;
  }, [mode, palette.particleRgbDark, palette.particleRgbLight]);

  useEffect(() => {
    targetPhaseRef.current = slideIndex * 0.55;
  }, [slideIndex]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;

    const currentRgb: [number, number, number] = [...targetRgbRef.current];
    let currentPhase = targetPhaseRef.current;
    let time = 0;

    // Smoothly damped pointer for organic elevation ripples
    const pointerTarget = { x: -9999, y: -9999, active: 0 };
    const pointer = { x: width * 0.5, y: height * 0.5, active: 0 };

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

    const onMove = (e: MouseEvent) => {
      pointerTarget.x = e.clientX;
      pointerTarget.y = e.clientY;
      pointerTarget.active = 1;
    };
    const onLeave = () => {
      pointerTarget.active = 0;
    };

    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', onMove, { passive: true });
    window.addEventListener('mouseleave', onLeave);

    const drawFrame = () => {
      ctx.clearRect(0, 0, width, height);

      // Smoothly interpolate color, slide phase, and pointer state
      const tRgb = targetRgbRef.current;
      currentRgb[0] += (tRgb[0] - currentRgb[0]) * 0.06;
      currentRgb[1] += (tRgb[1] - currentRgb[1]) * 0.06;
      currentRgb[2] += (tRgb[2] - currentRgb[2]) * 0.06;
      currentPhase += (targetPhaseRef.current - currentPhase) * 0.05;

      pointer.x += (pointerTarget.x - pointer.x) * 0.08;
      pointer.y += (pointerTarget.y - pointer.y) * 0.08;
      pointer.active += (pointerTarget.active - pointer.active) * 0.06;

      const isDark = modeRef.current === 'dark';
      const r = Math.round(currentRgb[0]);
      const g = Math.round(currentRgb[1]);
      const b = Math.round(currentRgb[2]);

      // 1. Architectural survey coordinate ticks (+)
      const tickSpacing = 136;
      const baseTickAlpha = isDark ? 0.11 : 0.14;
      ctx.lineWidth = 1;
      for (let gx = tickSpacing / 2; gx < width; gx += tickSpacing) {
        for (let gy = tickSpacing / 2; gy < height; gy += tickSpacing) {
          const dx = gx - pointer.x;
          const dy = gy - pointer.y;
          const dist = Math.hypot(dx, dy);
          const boost = pointer.active > 0.02 && dist < 210 ? (1 - dist / 210) * 0.24 * pointer.active : 0;
          const arm = boost > 0.02 ? 4.5 : 3;
          ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${baseTickAlpha + boost})`;
          ctx.beginPath();
          ctx.moveTo(gx - arm, gy);
          ctx.lineTo(gx + arm, gy);
          ctx.moveTo(gx, gy - arm);
          ctx.lineTo(gx, gy + arm);
          ctx.stroke();
        }
      }

      // 2. Living Topographic Contour Ribbons (11 isolines)
      const lines = 11;
      const stepX = Math.max(18, Math.floor(width / 54));

      for (let i = 0; i < lines; i++) {
        const norm = i / (lines - 1);
        const baseY = height * (0.1 + norm * 0.82);
        const isMajorRidge = i % 3 === 0;
        const alpha = isDark
          ? isMajorRidge
            ? 0.28
            : 0.14
          : isMajorRidge
            ? 0.26
            : 0.13;

        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
        ctx.lineWidth = isMajorRidge ? 1.35 : 0.9;
        ctx.beginPath();

        for (let x = -stepX; x <= width + stepX; x += stepX) {
          const nx = x / Math.max(width, 1);
          // Multi-octave elevation field
          const wave1 = Math.sin(nx * 5.2 + time * 0.42 + i * 0.48 + currentPhase) * 28;
          const wave2 = Math.cos(nx * 9.6 - time * 0.28 + i * 0.72 - currentPhase * 0.7) * 14;
          const wave3 = Math.sin(nx * 2.4 + time * 0.18 - i * 0.3) * 18;
          let y = baseY + wave1 + wave2 + wave3;

          // Pointer-reactive localized elevation ripple
          if (pointer.active > 0.01) {
            const dx = x - pointer.x;
            const dy = y - pointer.y;
            const dist = Math.hypot(dx, dy);
            if (dist < 240) {
              const falloff = Math.pow(1 - dist / 240, 2);
              const ripple = Math.sin(dist * 0.032 - time * 2.1) * 18 * falloff * pointer.active;
              y += ripple - 14 * falloff * pointer.active;
            }
          }

          if (x === -stepX) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      if (!reducedMotion) {
        time += 0.0085;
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
  }, [reducedMotion]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden transition-colors duration-500"
    >
      {/* Subtle per-slide radial atmospheric wash */}
      <div
        className="absolute inset-0 transition-all duration-700"
        style={{ background: mode === 'dark' ? palette.darkGradient : palette.lightGradient }}
      />

      {/* Persistent Topographic Telemetry Field Canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}
