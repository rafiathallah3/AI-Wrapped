import { useRef, useState } from 'react';
import {
  Check,
  Download,
  EyeOff,
  FileCode2,
  Image as ImageIcon,
  Palette,
  ShieldCheck,
} from 'lucide-react';
import type { WrappedPeriodReport, WrappedReport } from '@ai-wrapped/core';
import type { UiThemeMode } from '../components/AnimatedBackdrop';
import { SlideShell } from '../components/SlideShell';
import { ConfettiBurst } from '../components/ConfettiBurst';
import { SLIDE_PALETTES } from '../styles/palettes';
import {
  formatCompactNumber,
  formatCurrency,
  getSourceColor,
  getSourceLabel,
  type ShareCardTheme,
} from '../utils/formatters';
import {
  exportCardAsPng,
  exportCardAsSvg,
  exportStandaloneHtml,
} from '../export/exporters';

interface Slide16Props {
  report: WrappedReport;
  period: WrappedPeriodReport;
  anonymize: boolean;
  mode: UiThemeMode;
  reducedMotion: boolean;
  onToggleAnonymize: () => void;
}

const THEME_OPTIONS: Array<{ id: ShareCardTheme; label: string }> = [
  { id: 'kinetic', label: 'Kinetic Dark' },
  { id: 'crt', label: 'Retro CRT' },
  { id: 'editorial', label: 'Swiss Editorial' },
];

export function Slide13ShareBento({
  report,
  period,
  anonymize,
  mode,
  reducedMotion,
  onToggleAnonymize,
}: Slide16Props) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [theme, setTheme] = useState<ShareCardTheme>(mode === 'light' ? 'editorial' : 'kinetic');
  const [busy, setBusy] = useState<'png' | 'svg' | 'html' | null>(null);
  const [doneToast, setDoneToast] = useState<string | null>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });

  const flashToast = (msg: string) => {
    setDoneToast(msg);
    setTimeout(() => setDoneToast(null), 2200);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (reducedMotion || busy === 'png') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - py) * 7,
      ry: (px - 0.5) * 8,
      gx: Math.round(px * 100),
      gy: Math.round(py * 100),
      active: true,
    });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  };

  const handlePng = async () => {
    if (!cardRef.current) return;
    // Flatten 3D tilt before capturing crisp 2x PNG
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
    setBusy('png');
    try {
      await new Promise((r) => setTimeout(r, 40));
      await exportCardAsPng(cardRef.current, period.id, theme);
      flashToast('PNG card downloaded!');
    } finally {
      setBusy(null);
    }
  };

  const handleSvg = () => {
    setBusy('svg');
    try {
      exportCardAsSvg(period, theme, anonymize);
      flashToast('SVG vector card downloaded!');
    } finally {
      setBusy(null);
    }
  };

  const handleHtml = () => {
    setBusy('html');
    try {
      exportStandaloneHtml(report, period.id, anonymize);
      flashToast('Standalone offline HTML exported!');
    } finally {
      setBusy(null);
    }
  };

  const topProject = period.topProjects[0];
  const topProjectLabel = topProject
    ? anonymize
      ? topProject.codename
      : topProject.name
    : 'General Workspace';

  const cardThemeClass =
    theme === 'editorial'
      ? 'bg-[#F5F1E8] text-[#111111] border-2 border-[#111111] shadow-[8px_8px_0px_#111111]'
      : theme === 'crt'
        ? 'bg-[#040B07] text-emerald-300 border border-emerald-400/60 font-mono-tabular shadow-[0_0_50px_rgba(16,185,129,0.22)] crt-scanlines'
        : 'bg-gradient-to-br from-[#0F1324] via-[#0A0D18] to-[#121024] text-white border border-white/15 shadow-[0_24px_80px_rgba(0,0,0,0.65)]';

  const tileThemeClass =
    theme === 'editorial'
      ? 'bg-[#ECE6D8] border border-[#111111]/20'
      : theme === 'crt'
        ? 'bg-[#07180F]/90 border border-emerald-500/35'
        : 'bg-white/[0.045] border border-white/10';

  const mutedClass =
    theme === 'editorial'
      ? 'text-[#52524C]'
      : theme === 'crt'
        ? 'text-emerald-400/75'
        : 'text-slate-400';

  const accentTextClass =
    theme === 'editorial'
      ? 'text-[#FF3B1F]'
      : theme === 'crt'
        ? 'text-emerald-300'
        : 'text-emerald-300';

  const accent2TextClass =
    theme === 'editorial'
      ? 'text-[#0F766E]'
      : theme === 'crt'
        ? 'text-amber-300'
        : 'text-violet-300';

  return (
    <SlideShell
      eyebrow="Share Studio"
      palette={SLIDE_PALETTES.share!}
      mode={mode}
      reducedMotion={reducedMotion}
    >
      <ConfettiBurst disabled={reducedMotion} />

      {/* Controls Row */}
      <div
        className="mb-5 flex w-full max-w-3xl flex-wrap items-center justify-between gap-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="aw-pill flex items-center gap-1.5 rounded-full p-1">
          <Palette className="aw-text-muted ml-2 h-3.5 w-3.5" />
          {THEME_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setTheme(opt.id)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                theme === opt.id
                  ? mode === 'light'
                    ? 'bg-slate-900 text-white shadow'
                    : 'bg-white text-slate-950 shadow'
                  : 'aw-text-secondary hover:opacity-80'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onToggleAnonymize}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
            anonymize
              ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-500'
              : 'aw-pill aw-text-secondary hover:opacity-85'
          }`}
        >
          {anonymize ? <ShieldCheck className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          {anonymize ? 'NDA Safe: ON' : 'Anonymize Projects'}
        </button>
      </div>

      {/* 3D Perspective Tilt Wrapper */}
      <div
        className="w-full max-w-3xl"
        style={{ perspective: '1200px' }}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          ref={cardRef}
          style={{
            transform: tilt.active
              ? `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) scale(1.01)`
              : 'rotateX(0deg) rotateY(0deg) scale(1)',
            transition: tilt.active ? 'transform 0.08s ease-out' : 'transform 0.4s ease-out',
          }}
          className={`relative w-full overflow-hidden rounded-3xl p-6 text-left sm:p-7 ${cardThemeClass}`}
        >
          {/* Specular pointer glare overlay (excluded when flat/exporting) */}
          {tilt.active && (
            <div
              className="pointer-events-none absolute inset-0 z-10 opacity-25"
              style={{
                background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.55), transparent 55%)`,
              }}
            />
          )}

          {/* Header */}
          <div className="relative z-20 flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className={`text-[11px] font-extrabold tracking-[0.24em] uppercase ${accentTextClass}`}>
                AI WRAPPED // {period.label}
              </div>
              <h3 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">
                {period.archetype.title}
              </h3>
              <p className={`mt-1 text-xs sm:text-sm ${mutedClass}`}>{period.archetype.tagline}</p>
            </div>
            <div className={`rounded-xl px-3 py-1.5 text-right text-xs ${tileThemeClass}`}>
              <div className={`text-[10px] tracking-wider uppercase ${mutedClass}`}>Active Days</div>
              <div className="font-mono-tabular text-lg font-black">{period.activeDays}</div>
            </div>
          </div>

          {/* 6-Tile Bento Grid */}
          <div className="relative z-20 mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className={`rounded-2xl p-4 ${tileThemeClass}`}>
              <div className={`text-[10px] font-bold tracking-wider uppercase ${mutedClass}`}>Total Tokens</div>
              <div className={`mt-1 font-mono-tabular text-2xl font-black sm:text-3xl ${accentTextClass}`}>
                {formatCompactNumber(period.tokens.total)}
              </div>
              <div className={`mt-1 text-[11px] ${mutedClass}`}>
                Est. {formatCurrency(period.estimatedApiValueUsd)} · {period.equivalencies.typingHoursSaved}h saved
              </div>
            </div>

            <div className={`rounded-2xl p-4 ${tileThemeClass}`}>
              <div className={`text-[10px] font-bold tracking-wider uppercase ${mutedClass}`}>Cache Wizardry</div>
              <div className={`mt-1 font-mono-tabular text-2xl font-black sm:text-3xl ${accent2TextClass}`}>
                {period.cacheHitRatePercent}%
              </div>
              <div className={`mt-1 text-[11px] ${mutedClass}`}>
                ~{formatCurrency(period.estimatedCacheSavingsUsd)} saved
              </div>
            </div>

            <div className={`col-span-2 rounded-2xl p-4 sm:col-span-1 ${tileThemeClass}`}>
              <div className={`text-[10px] font-bold tracking-wider uppercase ${mutedClass}`}>
                #1 Project ({period.distinctProjects} total)
              </div>
              <div className="mt-1 truncate text-xl font-black">{topProjectLabel}</div>
              <div className={`mt-1 text-[11px] ${mutedClass}`}>
                Top Lang: {period.topLanguages[0]?.language ?? 'Mixed'}
              </div>
            </div>

            <div className={`rounded-2xl p-4 ${tileThemeClass}`}>
              <div className={`text-[10px] font-bold tracking-wider uppercase ${mutedClass}`}>Most Loyal Model</div>
              <div className="mt-1 truncate text-base font-black sm:text-lg">
                {period.mostLoyalModel?.displayName ?? 'AI'}
              </div>
              <div className={`mt-1 text-[11px] ${mutedClass}`}>
                {period.mostLoyalModel?.sharePercent ?? 100}% token share
              </div>
            </div>

            <div className={`rounded-2xl p-4 ${tileThemeClass}`}>
              <div className={`text-[10px] font-bold tracking-wider uppercase ${mutedClass}`}>Politeness &amp; Tone</div>
              <div className={`mt-1 font-mono-tabular text-2xl font-black ${accentTextClass}`}>
                {period.tone.politenessScore}/100
              </div>
              <div className={`mt-1 truncate text-[11px] ${mutedClass}`}>
                {period.tone.promptingStyle}
              </div>
            </div>

            <div className={`rounded-2xl p-4 ${tileThemeClass}`}>
              <div className={`text-[10px] font-bold tracking-wider uppercase ${mutedClass}`}>Chronotype</div>
              <div className={`mt-1 truncate text-base font-black ${accent2TextClass}`}>
                {period.chronotypeBadge}
              </div>
              <div className={`mt-1 text-[11px] ${mutedClass}`}>
                Peak {period.peakHourLabel} · {period.longestStreakDays}d streak
              </div>
            </div>
          </div>

          {/* Agents + Footer */}
          <div className="relative z-20 mt-4 flex flex-wrap items-center justify-between gap-2 pt-2">
            <div className="flex flex-wrap items-center gap-2">
              {period.sourceShare.slice(0, 5).map((s) => (
                <span
                  key={s.source}
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${tileThemeClass}`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{
                      backgroundColor: theme === 'crt' ? '#34D399' : getSourceColor(s.source),
                    }}
                  />
                  {getSourceLabel(s.source)}
                </span>
              ))}
            </div>
            <div className={`font-mono-tabular text-[11px] ${mutedClass}`}>
              npx ai-wrapped · {period.humanSessions} sessions
              {period.subagentRuns > 0 ? ` + ${period.subagentRuns} subagents` : ''}
            </div>
          </div>
        </div>
      </div>

      {/* Export Action Buttons */}
      <div
        className="mt-5 flex flex-wrap items-center justify-center gap-3"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={handlePng}
          disabled={busy !== null}
          className="inline-flex items-center gap-2 rounded-full bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-50"
        >
          <ImageIcon className="h-4 w-4" />
          {busy === 'png' ? 'Rendering PNG...' : 'Download PNG Card'}
        </button>

        <button
          type="button"
          onClick={handleSvg}
          disabled={busy !== null}
          className="aw-pill aw-text inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold transition hover:opacity-85 disabled:opacity-50"
        >
          <Download className="h-4 w-4" />
          Download SVG
        </button>

        <button
          type="button"
          onClick={handleHtml}
          disabled={busy !== null}
          className="aw-pill aw-text inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold transition hover:opacity-85 disabled:opacity-50"
        >
          <FileCode2 className="h-4 w-4" />
          Export Offline HTML
        </button>
      </div>

      {doneToast && (
        <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-1 text-xs font-bold text-emerald-500">
          <Check className="h-3.5 w-3.5" />
          {doneToast}
        </div>
      )}
    </SlideShell>
  );
}
