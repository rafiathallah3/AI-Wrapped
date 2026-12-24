import { useEffect, useState } from 'react';

interface CountUpProps {
  value: number;
  durationMs?: number;
  format?: (val: number) => string;
  className?: string;
}

export function CountUp({ value, durationMs = 900, format, className }: CountUpProps) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    let frame = 0;
    const start = performance.now();
    const target = Number.isFinite(value) ? value : 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      // easeOutExpo
      const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      setDisplay(target * eased);
      if (progress < 1) {
        frame = requestAnimationFrame(tick);
      } else {
        setDisplay(target);
      }
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, durationMs]);

  const text = format ? format(display) : Math.round(display).toLocaleString('en-US');
  return <span className={className}>{text}</span>;
}
