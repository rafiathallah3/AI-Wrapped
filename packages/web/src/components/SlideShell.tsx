import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import type { BackdropPalette, UiThemeMode } from './AnimatedBackdrop';

export interface SlideShellProps {
  eyebrow: string;
  palette?: BackdropPalette;
  mode: UiThemeMode;
  reducedMotion: boolean;
  align?: 'center' | 'left';
  children: ReactNode;
}

export function SlideShell({
  eyebrow,
  reducedMotion,
  align = 'center',
  children,
}: SlideShellProps) {
  const isLeft = align === 'left';

  return (
    <div className="relative flex h-full w-full flex-col overflow-y-auto px-5 pt-20 pb-20 sm:px-10 sm:pt-24">
      {/* my-auto centers short slides without clipping tall slides when scrolling 25/12/2026 00:38 */}
      <motion.div
        initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 20, scale: 0.99 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -14, scale: 0.99 }}
        transition={{ duration: reducedMotion ? 0.14 : 0.38, ease: [0.22, 1, 0.36, 1] }}
        className={`mx-auto my-auto flex w-full max-w-4xl flex-col ${
          isLeft ? 'items-start text-left' : 'items-center text-center'
        }`}
      >
        <motion.span
          initial={reducedMotion ? undefined : { opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.06, duration: 0.3 }}
          className="aw-pill aw-text-secondary mb-4 inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-[11px] font-bold tracking-[0.18em] uppercase"
        >
          {eyebrow}
        </motion.span>
        {children}
      </motion.div>
    </div>
  );
}
