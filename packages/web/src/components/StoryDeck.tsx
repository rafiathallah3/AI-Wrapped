import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronLeft,
  ChevronRight,
  EyeOff,
  Keyboard,
  Moon,
  MoreHorizontal,
  Music,
  Pause,
  Play,
  Share2,
  ShieldCheck,
  Sparkles,
  Sun,
  VolumeX,
  ZapOff,
} from 'lucide-react';
import type { WrappedReport } from '@ai-wrapped/core';
import { AnimatedBackdrop, type UiThemeMode } from './AnimatedBackdrop';
import { SLIDE_PALETTES, SLIDE_PALETTE_KEYS } from '../styles/palettes';
import { SYNTH_VIBE_LABELS, synthEngine, type SynthVibe } from '../audio/synthEngine';
import {
  Slide01Intro,
  Slide02TokensValue,
  Slide03CacheWizard,
  Slide05TopProjects,
  Slide06Languages,
  Slide07ModelEra,
} from '../slides/SlidesPart1';
import {
  Slide04HeatmapCalendar,
  Slide10SessionDepth,
  Slide12CatchphrasesMix,
} from '../slides/SlidesNew';
import {
  Slide08ToolPersonality,
  Slide09CodingRhythm,
  Slide11ToneMeter,
  Slide13DebugSpiral,
  Slide14PromptHallOfFame,
  Slide15ArchetypeRoast,
} from '../slides/SlidesPart2';
import { Slide13ShareBento } from '../slides/Slide13ShareBento';

const TOTAL_SLIDES = 16;
const AUTO_ADVANCE_MS = 7500;
const VIBE_ORDER: SynthVibe[] = ['lofi', 'synthwave', 'daylight'];

const SLIDE_TITLES = [
  'Intro & Active Days',
  'Token Telemetry & Equivalencies',
  'Cache Wizard',
  'Year in Pixels Heatmap',
  'Top Projects',
  'Languages',
  'Model Era',
  'Tool Personality',
  'Coding Rhythm',
  'Session Depth',
  'Tone Meter',
  'Catchphrases & Language Mix',
  'Debug Spiral',
  'Prompt Hall of Fame',
  'Archetype Roast',
  'Share Studio',
];

interface StoryDeckProps {
  report: WrappedReport;
}

export function StoryDeck({ report }: StoryDeckProps) {
  const [periodId, setPeriodId] = useState<string>(
    report.periods[report.defaultPeriodId]
      ? report.defaultPeriodId
      : (report.periodOrder[0] ?? 'all-time'),
  );
  const [slideIndex, setSlideIndex] = useState(0);
  const [anonymize, setAnonymize] = useState<boolean>(report.defaultAnonymized);
  const [autoPlay, setAutoPlay] = useState<boolean>(false);
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const [mode, setMode] = useState<UiThemeMode>(() => {
    try {
      const saved = window.localStorage.getItem('ai-wrapped-theme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore storage errors in sandboxed iframes
    }
    return 'dark';
  });

  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    try {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      return false;
    }
  });

  const [musicPlaying, setMusicPlaying] = useState(false);
  const [vibe, setVibe] = useState<SynthVibe>('lofi');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', mode);
    try {
      window.localStorage.setItem('ai-wrapped-theme', mode);
    } catch {
      // ignore
    }
  }, [mode]);

  useEffect(() => {
    return () => synthEngine.stop();
  }, []);

  // Close controls popover on outside click
  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [menuOpen]);

  const period = report.periods[periodId] ?? Object.values(report.periods)[0]!;

  const goNext = useCallback(() => {
    setSlideIndex((idx) => (idx < TOTAL_SLIDES - 1 ? idx + 1 : idx));
  }, []);

  const goPrev = useCallback(() => {
    setSlideIndex((idx) => (idx > 0 ? idx - 1 : idx));
  }, []);

  const toggleMusic = () => {
    const next = synthEngine.toggle();
    setMusicPlaying(next);
  };

  const cycleVibe = () => {
    const nextIdx = (VIBE_ORDER.indexOf(vibe) + 1) % VIBE_ORDER.length;
    const nextVibe = VIBE_ORDER[nextIdx]!;
    setVibe(nextVibe);
    synthEngine.setVibe(nextVibe);
    if (!musicPlaying) {
      synthEngine.start(nextVibe);
      setMusicPlaying(true);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === 'Escape' && menuOpen) {
        setMenuOpen(false);
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === ' ') {
        e.preventDefault();
        setAutoPlay((p) => !p);
      } else if (e.key >= '1' && e.key <= '9') {
        setSlideIndex(Number(e.key) - 1);
      } else if (e.key === '0') {
        setSlideIndex(TOTAL_SLIDES - 1);
      } else if (e.key.toLowerCase() === 'm') {
        setMusicPlaying(synthEngine.toggle());
      } else if (e.key.toLowerCase() === 't') {
        setMode((m) => (m === 'dark' ? 'light' : 'dark'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goNext, goPrev, menuOpen]);

  useEffect(() => {
    if (!autoPlay) return;
    if (slideIndex >= TOTAL_SLIDES - 1) {
      setAutoPlay(false);
      return;
    }
    const timer = setTimeout(goNext, AUTO_ADVANCE_MS);
    return () => clearTimeout(timer);
  }, [autoPlay, slideIndex, goNext]);

  const handleBackgroundTap = (e: React.MouseEvent<HTMLDivElement>) => {
    if (menuOpen) {
      setMenuOpen(false);
      return;
    }
    if (slideIndex === TOTAL_SLIDES - 1) return;
    if ((e.target as HTMLElement).closest('button, select, a')) return;
    const x = e.clientX;
    if (x < window.innerWidth * 0.3) goPrev();
    else goNext();
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (slideIndex === TOTAL_SLIDES - 1) return;
    const t = e.touches[0];
    if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || slideIndex === TOTAL_SLIDES - 1) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.35) {
      if (dx < 0) goNext();
      else goPrev();
    }
  };

  const activePaletteKey = SLIDE_PALETTE_KEYS[slideIndex] ?? 'intro';
  const activePalette = SLIDE_PALETTES[activePaletteKey] ?? SLIDE_PALETTES.intro!;
  const isLight = mode === 'light';

  const renderSlide = () => {
    const props = { period, anonymize, mode, reducedMotion, isDemo: report.isDemo };
    switch (slideIndex) {
      case 0:
        return <Slide01Intro key="s1" {...props} />;
      case 1:
        return <Slide02TokensValue key="s2" {...props} />;
      case 2:
        return <Slide03CacheWizard key="s3" {...props} />;
      case 3:
        return <Slide04HeatmapCalendar key="s4" {...props} />;
      case 4:
        return <Slide05TopProjects key="s5" {...props} />;
      case 5:
        return <Slide06Languages key="s6" {...props} />;
      case 6:
        return <Slide07ModelEra key="s7" {...props} />;
      case 7:
        return <Slide08ToolPersonality key="s8" {...props} />;
      case 8:
        return <Slide09CodingRhythm key="s9" {...props} />;
      case 9:
        return <Slide10SessionDepth key="s10" {...props} />;
      case 10:
        return <Slide11ToneMeter key="s11" {...props} />;
      case 11:
        return <Slide12CatchphrasesMix key="s12" {...props} />;
      case 12:
        return <Slide13DebugSpiral key="s13" {...props} />;
      case 13:
        return <Slide14PromptHallOfFame key="s14" {...props} />;
      case 14:
        return <Slide15ArchetypeRoast key="s15" {...props} />;
      case 15:
      default:
        return (
          <Slide13ShareBento
            key="s16"
            report={report}
            period={period}
            anonymize={anonymize}
            mode={mode}
            reducedMotion={reducedMotion}
            onToggleAnonymize={() => setAnonymize((v) => !v)}
          />
        );
    }
  };

  return (
    <div
      data-theme={mode}
      className="relative flex h-screen w-screen flex-col overflow-hidden select-none"
      onClick={handleBackgroundTap}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Persistent Topographic Telemetry Field — never unmounts between slides 25/12/2026 00:38 */}
      <AnimatedBackdrop
        palette={activePalette}
        mode={mode}
        reducedMotion={reducedMotion}
        slideIndex={slideIndex}
      />

      {/* Screen-reader live region for slide changes */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        Slide {slideIndex + 1} of {TOTAL_SLIDES}: {SLIDE_TITLES[slideIndex]}
      </div>

      {/* Top 16 Segmented Progress Bars + Slim Floating HUD */}
      <header className="fixed top-0 right-0 left-0 z-30 mx-auto w-full max-w-5xl px-4 pt-3 sm:px-6">
        <div className="flex gap-1" role="tablist" aria-label="Story slides">
          {Array.from({ length: TOTAL_SLIDES }).map((_, idx) => (
            <button
              key={idx}
              type="button"
              role="tab"
              aria-selected={idx === slideIndex}
              aria-label={`Go to slide ${idx + 1}: ${SLIDE_TITLES[idx]}`}
              onClick={(e) => {
                e.stopPropagation();
                setSlideIndex(idx);
              }}
              className="aw-track group relative h-1.5 flex-1 overflow-hidden rounded-full transition hover:opacity-85"
            >
              {idx < slideIndex ? (
                <div className="h-full w-full rounded-full bg-emerald-500" />
              ) : idx === slideIndex ? (
                autoPlay ? (
                  <motion.div
                    key={`progress-${slideIndex}-${periodId}`}
                    initial={{ width: '0%' }}
                    animate={{ width: '100%' }}
                    transition={{ duration: AUTO_ADVANCE_MS / 1000, ease: 'linear' }}
                    className={`h-full rounded-full ${isLight ? 'bg-slate-900' : 'bg-white'}`}
                  />
                ) : (
                  <div
                    className={`h-full w-full rounded-full ${isLight ? 'bg-slate-900' : 'bg-white'}`}
                  />
                )
              ) : null}
            </button>
          ))}
        </div>

        {/* Slim 4-Item Primary HUD Bar */}
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={`font-mono-tabular shrink-0 text-xs font-extrabold tracking-widest uppercase ${
                isLight ? 'text-emerald-800' : 'text-emerald-300'
              }`}
            >
              AI WRAPPED
            </span>
            {report.periodOrder.length > 1 && (
              <select
                value={periodId}
                onChange={(e) => {
                  setPeriodId(e.target.value);
                  setSlideIndex(0);
                }}
                onClick={(e) => e.stopPropagation()}
                aria-label="Select replay time window"
                className="aw-hud aw-text max-w-[140px] truncate rounded-full px-3 py-1 text-xs font-semibold outline-none sm:max-w-none"
              >
                {report.periodOrder.map((pid) => (
                  <option
                    key={pid}
                    value={pid}
                    className={isLight ? 'bg-[#F7F5EF] text-slate-900' : 'bg-slate-900 text-white'}
                  >
                    {report.periods[pid]?.label ?? pid}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
            {/* Offline Synth Music Pill */}
            <div className="aw-hud inline-flex items-center rounded-full p-0.5">
              <button
                type="button"
                onClick={toggleMusic}
                aria-label={musicPlaying ? 'Pause background synth music' : 'Play background synth music'}
                aria-pressed={musicPlaying}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                  musicPlaying
                    ? 'bg-emerald-500 text-slate-950'
                    : 'aw-text-secondary hover:opacity-85'
                }`}
                title="Toggle offline soundtrack (M)"
              >
                {musicPlaying ? (
                  <span className="flex h-3 items-end gap-[2px]" aria-hidden="true">
                    <span className="eq-bar h-full w-[2px] rounded-full bg-slate-950" style={{ animationDelay: '0ms' }} />
                    <span className="eq-bar h-full w-[2px] rounded-full bg-slate-950" style={{ animationDelay: '180ms' }} />
                    <span className="eq-bar h-full w-[2px] rounded-full bg-slate-950" style={{ animationDelay: '340ms' }} />
                  </span>
                ) : (
                  <Music className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">{musicPlaying ? SYNTH_VIBE_LABELS[vibe] : 'Vibe'}</span>
              </button>
              {musicPlaying && (
                <button
                  type="button"
                  onClick={cycleVibe}
                  aria-label="Switch synth soundtrack vibe"
                  className="aw-text-muted px-2 py-1 text-[11px] font-bold hover:opacity-80"
                  title="Switch synth vibe"
                >
                  ↻
                </button>
              )}
              {!musicPlaying && (
                <span className="sr-only">
                  <VolumeX />
                </span>
              )}
            </div>

            {/* Dark / Warm Editorial Light Toggle */}
            <button
              type="button"
              onClick={() => setMode((m) => (m === 'dark' ? 'light' : 'dark'))}
              aria-label={isLight ? 'Switch to Dark theme' : 'Switch to Warm Editorial Light theme'}
              aria-pressed={isLight}
              className="aw-hud aw-text inline-flex items-center gap-1 rounded-full p-2 text-xs font-semibold transition hover:opacity-85"
              title="Toggle Dark / Light theme (T)"
            >
              {mode === 'dark' ? (
                <Sun className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-indigo-700" aria-hidden="true" />
              )}
            </button>

            {/* Jump to Share Card / Trigger Share */}
            <button
              type="button"
              onClick={() => {
                if (slideIndex === TOTAL_SLIDES - 1) {
                  window.dispatchEvent(new CustomEvent('ai-wrapped:focus-share'));
                } else {
                  setSlideIndex(TOTAL_SLIDES - 1);
                }
              }}
              aria-label={slideIndex === TOTAL_SLIDES - 1 ? 'Open share actions' : 'Jump to Share Studio'}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold backdrop-blur-md transition ${
                isLight
                  ? 'border-emerald-700/35 bg-emerald-700/10 text-emerald-800 hover:bg-emerald-700/20'
                  : 'border-emerald-400/35 bg-emerald-400/15 text-emerald-300 hover:bg-emerald-400/25'
              }`}
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Share</span>
            </button>

            {/* Controls Popover (Auto-Play, NDA Safe, Reduced Motion, Shortcuts) */}
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-label="More playback and privacy controls"
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                className={`aw-hud inline-flex items-center rounded-full p-2 text-xs transition hover:opacity-85 ${
                  anonymize || autoPlay || reducedMotion
                    ? isLight
                      ? 'text-emerald-800'
                      : 'text-emerald-300'
                    : 'aw-text'
                }`}
                title="Playback, privacy & shortcuts"
              >
                <MoreHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="aw-card absolute right-0 mt-2 w-60 rounded-2xl p-2 text-left shadow-xl"
                >
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={autoPlay}
                    onClick={() => setAutoPlay((p) => !p)}
                    className="aw-text flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold transition hover:bg-white/10"
                  >
                    <span className="flex items-center gap-2">
                      {autoPlay ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      Auto-Play Deck
                    </span>
                    <span className="aw-text-muted font-mono-tabular text-[11px]">
                      {autoPlay ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={anonymize}
                    onClick={() => setAnonymize((v) => !v)}
                    className="aw-text flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold transition hover:bg-white/10"
                  >
                    <span className="flex items-center gap-2">
                      {anonymize ? (
                        <ShieldCheck className={`h-3.5 w-3.5 ${isLight ? 'text-emerald-700' : 'text-emerald-300'}`} />
                      ) : (
                        <EyeOff className="h-3.5 w-3.5" />
                      )}
                      NDA Anonymize
                    </span>
                    <span
                      className={`font-mono-tabular text-[11px] font-bold ${
                        anonymize
                          ? isLight
                            ? 'text-emerald-800'
                            : 'text-emerald-300'
                          : 'aw-text-muted'
                      }`}
                    >
                      {anonymize ? 'SAFE' : 'OFF'}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={reducedMotion}
                    onClick={() => setReducedMotion((r) => !r)}
                    className="aw-text flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold transition hover:bg-white/10"
                  >
                    <span className="flex items-center gap-2">
                      {reducedMotion ? (
                        <ZapOff className={`h-3.5 w-3.5 ${isLight ? 'text-amber-700' : 'text-amber-300'}`} />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      Reduced Motion
                    </span>
                    <span
                      className={`font-mono-tabular text-[11px] font-bold ${
                        reducedMotion
                          ? isLight
                            ? 'text-amber-800'
                            : 'text-amber-300'
                          : 'aw-text-muted'
                      }`}
                    >
                      {reducedMotion ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  <div className="my-1.5 border-t border-[var(--border-subtle)]" />

                  <div className="px-3 py-1.5">
                    <div className="aw-text-muted mb-1.5 flex items-center gap-1.5 text-[11px] font-bold tracking-wider uppercase">
                      <Keyboard className="h-3 w-3" />
                      Shortcuts
                    </div>
                    <div className="aw-text-secondary grid grid-cols-2 gap-y-1 font-mono-tabular text-[11px]">
                      <span>← / →</span>
                      <span className="text-right">Navigate</span>
                      <span>Space</span>
                      <span className="text-right">Auto-Play</span>
                      <span>M / T</span>
                      <span className="text-right">Music / Theme</span>
                      <span>1–9, 0</span>
                      <span className="text-right">Jump / Share</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Active Slide Content */}
      <main className="relative z-10 h-full w-full">
        <AnimatePresence mode="wait">{renderSlide()}</AnimatePresence>
      </main>

      {/* Bottom Navigation Controls */}
      <footer className="pointer-events-none fixed right-0 bottom-0 left-0 z-30 mx-auto flex w-full max-w-5xl items-center justify-between px-4 pb-4 sm:px-6">
        <button
          type="button"
          disabled={slideIndex === 0}
          onClick={(e) => {
            e.stopPropagation();
            goPrev();
          }}
          className="aw-hud aw-text pointer-events-auto inline-flex items-center gap-1 rounded-full px-3.5 py-2 text-xs font-semibold transition hover:opacity-85 disabled:opacity-25"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          Prev
        </button>

        <span className="aw-text-muted font-mono-tabular text-xs font-semibold">
          {String(slideIndex + 1).padStart(2, '0')} / {TOTAL_SLIDES}
        </span>

        <button
          type="button"
          disabled={slideIndex === TOTAL_SLIDES - 1}
          onClick={(e) => {
            e.stopPropagation();
            goNext();
          }}
          className="aw-hud aw-text pointer-events-auto inline-flex items-center gap-1 rounded-full px-3.5 py-2 text-xs font-semibold transition hover:opacity-85 disabled:opacity-25"
        >
          Next
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </footer>
    </div>
  );
}
