import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { AnimatedBackdrop, type BackdropPalette, type UiThemeMode } from './AnimatedBackdrop';

export interface SlideShellProps {
  eyebrow: string;
  palette: BackdropPalette;
  mode: UiThemeMode;
  reducedMotion: boolean;
  children: ReactNode;
}

export function SlideShell({ eyebrow, palette, mode, reducedMotion, children }: SlideShellProps) {
  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-y-auto px-5 pt-24 pb-20 sm:px-10">
      <AnimatedBackdrop palette={palette} mode={mode} reducedMotion={reducedMotion} />

      <motion.div
        initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -18, scale: 0.985 }}
        transition={{ duration: reducedMotion ? 0.15 : 0.42, ease: [0.22, 1, 0.36, 1] }}
        className="mx-auto flex w-full max-w-4xl flex-col items-center text-center"
      >
        <motion.span
          initial={reducedMotion ? undefined : { opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08, duration: 0.35 }}
          className="aw-pill aw-text-secondary mb-4 inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-[11px] font-bold tracking-[0.22em] uppercase"
        >
          {eyebrow}
        </motion.span>
        {children}
      </motion.div>
    </div>
  );
}
