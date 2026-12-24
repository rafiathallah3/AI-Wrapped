import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import {
  ChevronLeft,
  ChevronRight,
  EyeOff,
  Moon,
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
import type { UiThemeMode } from './AnimatedBackdrop';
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

interface StoryDeckProps {
  report: WrappedReport;
}

export function StoryDeck({ report }: StoryDeckProps) {
  const [periodId, setPeriodId] = useState<string>(
    report.periods[report.defaultPeriodId] ? report.defaultPeriodId : report.periodOrder[0] ?? 'all-time',
  );
  const [slideIndex, setSlideIndex] = useState(0);
  const [anonymize, setAnonymize] = useState<boolean>(report.defaultAnonymized);
  const [autoPlay, setAutoPlay] = useState<boolean>(false);

  // Start in Neo-Spotify Kinetic Dark by default; persist user toggle in localStorage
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
  }, [goNext, goPrev]);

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
    if (slideIndex === TOTAL_SLIDES - 1) return;
    if ((e.target as HTMLElement).closest('button, select, a')) return;
    const x = e.clientX;
    if (x < window.innerWidth * 0.3) goPrev();
    else goNext();
  };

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
    >
      {/* Top 16 Segmented Progress Bars + Floating Glass HUD */}
      <header className="fixed top-0 right-0 left-0 z-30 mx-auto w-full max-w-5xl px-4 pt-3 sm:px-6">
        <div className="flex gap-1">
          {Array.from({ length: TOTAL_SLIDES }).map((_, idx) => (
            <button
              key={idx}
              type="button"
              aria-label={`Go to slide ${idx + 1}`}
              onClick={(e) => {
                e.stopPropagation();
                setSlideIndex(idx);
              }}
              className="aw-track group relative h-1.5 flex-1 overflow-hidden rounded-full transition hover:opacity-85"
            >
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  idx < slideIndex
                    ? 'w-full bg-emerald-500'
                    : idx === slideIndex
                      ? mode === 'light'
                        ? 'w-full bg-slate-900'
                        : 'w-full bg-white'
                      : 'w-0 bg-transparent'
                }`}
              />
            </button>
          ))}
        </div>

        {/* HUD Bar */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`font-mono-tabular text-xs font-extrabold tracking-widest uppercase ${
                mode === 'light' ? 'text-emerald-700' : 'text-emerald-300'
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
                className="aw-hud aw-text rounded-full px-3 py-1 text-xs font-semibold outline-none"
              >
                {report.periodOrder.map((pid) => (
                  <option
                    key={pid}
                    value={pid}
                    className={mode === 'light' ? 'bg-[#F7F5EF] text-slate-900' : 'bg-slate-900 text-white'}
                  >
                    {report.periods[pid]?.label ?? pid}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
            {/* Glowing Offline Synth Music Pill */}
            <div className="aw-hud inline-flex items-center rounded-full p-0.5">
              <button
                type="button"
                onClick={toggleMusic}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                  musicPlaying
                    ? 'bg-emerald-500 text-slate-950 shadow-[0_0_16px_rgba(16,185,129,0.5)]'
                    : 'aw-text-secondary hover:opacity-85'
                }`}
                title="Toggle offline procedural soundtrack (M)"
              >
                {musicPlaying ? (
                  <span className="flex h-3 items-end gap-[2px]">
                    <span className="eq-bar h-full w-[2px] rounded-full bg-slate-950" style={{ animationDelay: '0ms' }} />
                    <span className="eq-bar h-full w-[2px] rounded-full bg-slate-950" style={{ animationDelay: '180ms' }} />
                    <span className="eq-bar h-full w-[2px] rounded-full bg-slate-950" style={{ animationDelay: '340ms' }} />
                  </span>
                ) : (
                  <Music className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">{musicPlaying ? SYNTH_VIBE_LABELS[vibe] : 'Play Vibe'}</span>
              </button>
              {musicPlaying && (
                <button
                  type="button"
                  onClick={cycleVibe}
                  className="aw-text-muted px-2 py-1 text-[10px] font-bold hover:opacity-80"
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
              className="aw-hud aw-text inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold transition hover:opacity-85"
              title="Toggle Dark / Warm Editorial Daylight theme (T)"
            >
              {mode === 'dark' ? <Sun className="h-3.5 w-3.5 text-amber-300" /> : <Moon className="h-3.5 w-3.5 text-indigo-600" />}
            </button>

            {/* Reduced Motion Toggle */}
            <button
              type="button"
              onClick={() => setReducedMotion((r) => !r)}
              className={`aw-hud inline-flex items-center rounded-full px-2.5 py-1.5 text-xs transition hover:opacity-85 ${
                reducedMotion ? 'text-amber-400' : 'aw-text-muted'
              }`}
              title={reducedMotion ? 'Motion reduced (click to enable animations)' : 'Reduce background motion'}
            >
              {reducedMotion ? <ZapOff className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
            </button>

            {/* Auto-Play Toggle */}
            <button
              type="button"
              onClick={() => setAutoPlay((p) => !p)}
              className="aw-hud aw-text inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs transition hover:opacity-85"
              title="Toggle auto-play (Space)"
            >
              {autoPlay ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            </button>

            {/* NDA Anonymize Toggle */}
            <button
              type="button"
              onClick={() => setAnonymize((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold backdrop-blur-md transition ${
                anonymize
                  ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-500'
                  : 'aw-hud aw-text-secondary hover:opacity-85'
              }`}
              title="Anonymize real repository names for NDA-safe screenshots"
            >
              {anonymize ? <ShieldCheck className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              <span className="hidden md:inline">{anonymize ? 'NDA Safe' : 'Anonymize'}</span>
            </button>

            {/* Jump to Share Card */}
            <button
              type="button"
              onClick={() => setSlideIndex(TOTAL_SLIDES - 1)}
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-500 backdrop-blur-md hover:bg-emerald-500/25"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Share</span>
            </button>
          </div>
        </div>
      </header>

      {/* Active Slide Content */}
      <main className="h-full w-full">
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
          <ChevronLeft className="h-4 w-4" />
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
          <ChevronRight className="h-4 w-4" />
        </button>
      </footer>
    </div>
  );
}
