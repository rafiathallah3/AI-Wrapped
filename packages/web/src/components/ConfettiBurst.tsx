import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

interface ConfettiBurstProps {
  disabled?: boolean;
}

const CONFETTI_COLORS = ['#34D399', '#38BDF8', '#A78BFA', '#F43F5E', '#FBBF24', '#F97316'];

export function ConfettiBurst({ disabled }: ConfettiBurstProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (disabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const pieces = Array.from({ length: 78 }, () => {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.5;
      const speed = 5 + Math.random() * 9;
      return {
        x: width * (0.25 + Math.random() * 0.5),
        y: height * 0.35 + (Math.random() - 0.5) * 60,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2,
        w: 5 + Math.random() * 6,
        h: 3 + Math.random() * 4,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.22,
        color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)]!,
        life: 1,
      };
    });

    let rafId = 0;
    let frame = 0;
    const animate = () => {
      frame += 1;
      ctx.clearRect(0, 0, width, height);
      let alive = 0;

      for (const p of pieces) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.22; // gravity
        p.vx *= 0.985;
        p.rot += p.vRot;
        p.life = Math.max(0, 1 - frame / 105);

        if (p.life > 0.02 && p.y < height + 30) {
          alive += 1;
          ctx.save();
          ctx.globalAlpha = p.life;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          ctx.restore();
        }
      }

      if (alive > 0 && frame < 115) {
        rafId = requestAnimationFrame(animate);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafId);
  }, [disabled]);

  if (disabled || typeof document === 'undefined') return null;
  // Portal to document.body so SlideShell's Framer Motion transform doesn't hijack position:fixed 25/12/2026 01:04
  return createPortal(
    <canvas ref={canvasRef} className="pointer-events-none fixed inset-0 z-50" />,
    document.body,
  );
}
