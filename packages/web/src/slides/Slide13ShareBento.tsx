import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  EyeOff,
  FileCode2,
  Flame,
  Image as ImageIcon,
  Palette,
  Share2,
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
  buildShareSummaryText,
  copyCardPngToClipboard,
  exportCardAsPng,
  exportCardAsSvg,
  exportStandaloneHtml,
  renderCardToPngBlob,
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
  const shareBarRef = useRef<HTMLDivElement>(null);
  const [theme, setTheme] = useState<ShareCardTheme>(mode === 'light' ? 'editorial' : 'kinetic');
  const [busy, setBusy] = useState<'png' | 'copy-png' | 'svg' | 'html' | 'native' | null>(null);
  const [toast, setToast] = useState<{ msg: string; tone: 'ok' | 'error' } | null>(null);
  const [sharePulse, setSharePulse] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });

  const flashToast = (msg: string, tone: 'ok' | 'error' = 'ok') => {
    setToast({ msg, tone });
    setTimeout(() => setToast(null), 2800);
  };

  // Respond when user clicks the top-right HUD Share button while already on Slide 16
  useEffect(() => {
    const onFocusShare = () => {
      shareBarRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setSharePulse(true);
      setTimeout(() => setSharePulse(false), 1200);
    };
    window.addEventListener('ai-wrapped:focus-share', onFocusShare);
    return () => window.removeEventListener('ai-wrapped:focus-share', onFocusShare);
  }, []);

  // Build 12-week (84-day) mini heatmap strip anchored to latest activity date
  const miniHeatmap = useMemo(() => {
    const byDate = new Map(period.dailyActivity.map((d) => [d.date, d.tokens]));
    const latest = period.dailyActivity.length
      ? new Date(`${period.dailyActivity[period.dailyActivity.length - 1]!.date}T12:00:00`)
      : new Date();
    const totalDays = 84; // 12 weeks x 7 days
    const cells = Array.from({ length: totalDays }, (_, i) => {
      const d = new Date(latest.getTime() - (totalDays - 1 - i) * 86_400_000);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return byDate.get(key) ?? 0;
    });
    const max = Math.max(...cells, 1);
    return { cells, max };
  }, [period.dailyActivity]);

  const getMiniCellColor = (tokens: number) => {
    if (tokens <= 0) {
      return theme === 'editorial'
        ? 'rgba(17,17,17,0.09)'
        : theme === 'crt'
          ? 'rgba(16,185,129,0.12)'
          : 'rgba(255,255,255,0.08)';
    }
    const r = tokens / miniHeatmap.max;
    if (theme === 'editorial') {
      if (r >= 0.65) return '#FF3B1F';
      if (r >= 0.3) return '#0F766E';
      return '#5EEAD4';
    }
    if (r >= 0.65) return '#34D399';
    if (r >= 0.3) return '#10B981';
    return '#065F46';
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (reducedMotion || busy !== null) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - py) * 6,
      ry: (px - 0.5) * 7,
      gx: Math.round(px * 100),
      gy: Math.round(py * 100),
      active: true,
    });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  };

  const flattenCard = async () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
    await new Promise((r) => setTimeout(r, 40));
  };

  const handlePng = async () => {
    if (!cardRef.current) return;
    setBusy('png');
    try {
      await flattenCard();
      await exportCardAsPng(cardRef.current, period.id, theme);
      flashToast('PNG card downloaded!');
    } catch {
      flashToast('PNG export failed — try SVG or Offline HTML instead.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleCopyPng = async () => {
    if (!cardRef.current) return;
    setBusy('copy-png');
    try {
      await flattenCard();
      await copyCardPngToClipboard(cardRef.current, theme);
      flashToast('PNG copied! Paste directly into X, Reddit, or Discord.');
    } catch {
      flashToast('Clipboard image copy unavailable — use Download PNG instead.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleSvg = () => {
    setBusy('svg');
    try {
      exportCardAsSvg(period, theme, anonymize);
      flashToast('SVG vector card downloaded!');
    } catch {
      flashToast('SVG export failed — please try again.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleHtml = () => {
    setBusy('html');
    try {
      exportStandaloneHtml(report, period.id, anonymize);
      flashToast('Standalone offline HTML exported!');
    } catch {
      flashToast('Offline HTML export failed — please try again.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const summaryText = useMemo(
    () => buildShareSummaryText(period, anonymize),
    [period, anonymize],
  );

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      flashToast('Wrapped summary copied to clipboard!');
    } catch {
      flashToast('Could not copy text — check browser permissions.', 'error');
    }
  };

  const handleShareX = () => {
    const url = `https://x.com/intent/tweet?text=${encodeURIComponent(summaryText)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleShareReddit = () => {
    const title = `My ${period.label} AI Wrapped: ${period.archetype.title} (${period.activeDays} active days, ${formatCompactNumber(period.tokens.total)} tokens)`;
    const url = `https://www.reddit.com/submit?title=${encodeURIComponent(title)}&text=${encodeURIComponent(summaryText)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleShareLinkedIn = () => {
    const url = `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(summaryText)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleNativeShare = async () => {
    if (!navigator.share) {
      await handleCopyText();
      return;
    }
    setBusy('native');
    try {
      const shareData: ShareData = {
        title: `AI Wrapped — ${period.label}`,
        text: summaryText,
      };
      if (cardRef.current && navigator.canShare) {
        await flattenCard();
        const blob = await renderCardToPngBlob(cardRef.current, theme);
        const file = new File([blob], `ai-wrapped-${period.id}.png`, { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          shareData.files = [file];
        }
      }
      await navigator.share(shareData);
      flashToast('Shared!');
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        flashToast('Native share cancelled or unavailable.', 'error');
      }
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
        ? 'bg-[#040B07] text-emerald-300 border border-emerald-400/60 font-mono-tabular shadow-[0_0_42px_rgba(16,185,129,0.2)] crt-scanlines'
        : 'bg-gradient-to-br from-[#0F1324] via-[#0A0D18] to-[#121024] text-white border border-white/15 shadow-[0_24px_70px_rgba(0,0,0,0.55)]';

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
        className="mb-4 flex w-full max-w-3xl flex-wrap items-center justify-between gap-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="aw-pill flex items-center gap-1.5 rounded-full p-1">
          <Palette className="aw-text-muted ml-2 h-3.5 w-3.5" aria-hidden="true" />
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
              ? mode === 'light'
                ? 'border-emerald-700/40 bg-emerald-700/12 text-emerald-800'
                : 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
              : 'aw-pill aw-text-secondary hover:opacity-85'
          }`}
        >
          {anonymize ? <ShieldCheck className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          {anonymize ? 'NDA Safe: ON' : 'Anonymize Projects'}
        </button>
      </div>

      {/* 3D Perspective Tilt Wrapper — Asymmetric Bento Poster */}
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
          className={`relative w-full overflow-hidden rounded-3xl p-5 text-left sm:p-6 ${cardThemeClass}`}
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

          {/* Asymmetric Hero Header: Identity (Left) + Prominent Active Days & Mini Heatmap (Right) */}
          <div className="relative z-20 grid grid-cols-1 gap-4 sm:grid-cols-12 sm:items-stretch">
            <div className="flex flex-col justify-between sm:col-span-7">
              <div>
                <div className={`text-[11px] font-extrabold tracking-[0.22em] uppercase ${accentTextClass}`}>
                  AI WRAPPED // {period.label}
                </div>
                <h3 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">
                  {period.archetype.title}
                </h3>
                <p className={`mt-1 text-xs leading-relaxed sm:text-sm ${mutedClass}`}>
                  {period.archetype.tagline}
                </p>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-1.5">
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
            </div>

            {/* Prominent Active Days + Streak + 12-Week Mini Heatmap */}
            <div className={`flex flex-col justify-between rounded-2xl p-3.5 sm:col-span-5 ${tileThemeClass}`}>
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <div className={`text-[10px] font-bold tracking-wider uppercase ${mutedClass}`}>
                    Active Days
                  </div>
                  <div className={`font-mono-tabular text-3xl leading-none font-black sm:text-4xl ${accentTextClass}`}>
                    {period.activeDays}
                  </div>
                </div>
                <div className="text-right">
                  <div className={`inline-flex items-center gap-1 font-mono-tabular text-xs font-black ${accent2TextClass}`}>
                    <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                    {period.longestStreakDays}d streak
                  </div>
                  <div className={`mt-0.5 font-mono-tabular text-[10px] ${mutedClass}`}>
                    {period.totalPrompts.toLocaleString()} prompts
                  </div>
                </div>
              </div>

              <div className="mt-3">
                <div className="grid grid-flow-col grid-rows-7 gap-[3px]">
                  {miniHeatmap.cells.map((tok, i) => (
                    <span
                      key={i}
                      style={{ backgroundColor: getMiniCellColor(tok) }}
                      className="h-[7px] w-full rounded-[2px]"
                    />
                  ))}
                </div>
                <div className={`mt-1.5 flex items-center justify-between font-mono-tabular text-[9px] uppercase ${mutedClass}`}>
                  <span>Last 12 weeks</span>
                  <span>{period.humanSessions} sessions</span>
                </div>
              </div>
            </div>
          </div>

          {/* 6-Tile Telemetry Bento Grid */}
          <div className="relative z-20 mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className={`rounded-2xl p-3.5 ${tileThemeClass}`}>
              <div className={`text-[10px] font-bold tracking-wider uppercase ${mutedClass}`}>Total Tokens</div>
              <div className={`mt-1 font-mono-tabular text-2xl font-black sm:text-3xl ${accentTextClass}`}>
                {formatCompactNumber(period.tokens.total)}
              </div>
              <div className={`mt-1 text-[11px] ${mutedClass}`}>
                Est. {formatCurrency(period.estimatedApiValueUsd)} · {period.equivalencies.typingHoursSaved}h saved
              </div>
            </div>

            <div className={`rounded-2xl p-3.5 ${tileThemeClass}`}>
              <div className={`text-[10px] font-bold tracking-wider uppercase ${mutedClass}`}>Cache Wizardry</div>
              <div className={`mt-1 font-mono-tabular text-2xl font-black sm:text-3xl ${accent2TextClass}`}>
                {period.cacheHitRatePercent}%
              </div>
              <div className={`mt-1 text-[11px] ${mutedClass}`}>
                ~{formatCurrency(period.estimatedCacheSavingsUsd)} saved
              </div>
            </div>

            <div className={`col-span-2 rounded-2xl p-3.5 sm:col-span-1 ${tileThemeClass}`}>
              <div className={`text-[10px] font-bold tracking-wider uppercase ${mutedClass}`}>
                #1 Project ({period.distinctProjects} total)
              </div>
              <div className="mt-1 truncate text-xl font-black">{topProjectLabel}</div>
              <div className={`mt-1 text-[11px] ${mutedClass}`}>
                Top Lang: {period.topLanguages[0]?.language ?? 'Mixed'}
              </div>
            </div>

            <div className={`rounded-2xl p-3.5 ${tileThemeClass}`}>
              <div className={`text-[10px] font-bold tracking-wider uppercase ${mutedClass}`}>Most Loyal Model</div>
              <div className="mt-1 truncate text-base font-black sm:text-lg">
                {period.mostLoyalModel?.displayName ?? 'AI'}
              </div>
              <div className={`mt-1 text-[11px] ${mutedClass}`}>
                {period.mostLoyalModel?.sharePercent ?? 100}% token share
              </div>
            </div>

            <div className={`rounded-2xl p-3.5 ${tileThemeClass}`}>
              <div className={`text-[10px] font-bold tracking-wider uppercase ${mutedClass}`}>Politeness &amp; Tone</div>
              <div className={`mt-1 font-mono-tabular text-2xl font-black ${accentTextClass}`}>
                {period.tone.politenessScore}/100
              </div>
              <div className={`mt-1 truncate text-[11px] ${mutedClass}`}>
                {period.tone.promptingStyle}
              </div>
            </div>

            <div className={`rounded-2xl p-3.5 ${tileThemeClass}`}>
              <div className={`text-[10px] font-bold tracking-wider uppercase ${mutedClass}`}>Chronotype</div>
              <div className={`mt-1 truncate text-base font-black ${accent2TextClass}`}>
                {period.chronotypeBadge}
              </div>
              <div className={`mt-1 text-[11px] ${mutedClass}`}>
                Peak {period.peakHourLabel}
                {period.subagentRuns > 0 ? ` · ${period.subagentRuns} subagents` : ''}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className={`relative z-20 mt-3.5 flex flex-wrap items-center justify-between gap-2 font-mono-tabular text-[11px] ${mutedClass}`}>
            <span>npx ai-code-wrapped</span>
            <span>
              {period.busiestDay
                ? `Busiest day: ${period.busiestDay.date} (${formatCompactNumber(period.busiestDay.tokens)} tok)`
                : `${period.humanSessions} sessions`}
            </span>
          </div>
        </div>
      </div>

      {/* Export + Social Share Action Bar */}
      <div
        ref={shareBarRef}
        className={`mt-4 flex w-full max-w-3xl flex-col items-center gap-2.5 rounded-2xl p-2 transition ${
          sharePulse ? 'ring-2 ring-emerald-500/60' : ''
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Row 1: Export & Clipboard */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={handlePng}
            disabled={busy !== null}
            className="inline-flex items-center gap-2 rounded-full bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50 sm:text-sm"
          >
            <ImageIcon className="h-4 w-4" aria-hidden="true" />
            {busy === 'png' ? 'Rendering...' : 'Download PNG'}
          </button>

          <button
            type="button"
            onClick={handleCopyPng}
            disabled={busy !== null}
            className="aw-pill aw-text inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition hover:opacity-85 disabled:opacity-50 sm:text-sm"
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            {busy === 'copy-png' ? 'Copying...' : 'Copy PNG'}
          </button>

          <button
            type="button"
            onClick={handleSvg}
            disabled={busy !== null}
            className="aw-pill aw-text inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition hover:opacity-85 disabled:opacity-50 sm:text-sm"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            SVG
          </button>

          <button
            type="button"
            onClick={handleHtml}
            disabled={busy !== null}
            className="aw-pill aw-text inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition hover:opacity-85 disabled:opacity-50 sm:text-sm"
          >
            <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
            Offline HTML
          </button>
        </div>

        {/* Row 2: Social Sharing (X, Reddit, LinkedIn, Copy Text, Native Share) */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={handleShareX}
            className="aw-hud aw-text inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition hover:opacity-85"
          >
            Share on X
          </button>
          <button
            type="button"
            onClick={handleShareReddit}
            className="aw-hud aw-text inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition hover:opacity-85"
          >
            Share on Reddit
          </button>
          <button
            type="button"
            onClick={handleShareLinkedIn}
            className="aw-hud aw-text inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition hover:opacity-85"
          >
            LinkedIn
          </button>
          <button
            type="button"
            onClick={handleCopyText}
            className="aw-hud aw-text-secondary inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition hover:opacity-85"
          >
            <Copy className="h-3 w-3" aria-hidden="true" />
            Copy Text
          </button>
          {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
            <button
              type="button"
              onClick={handleNativeShare}
              disabled={busy !== null}
              className="aw-hud aw-text inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition hover:opacity-85 disabled:opacity-50"
            >
              <Share2 className="h-3 w-3" aria-hidden="true" />
              {busy === 'native' ? 'Sharing...' : 'More...'}
            </button>
          )}
        </div>
      </div>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`mt-2 inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 text-xs font-bold ${
            toast.tone === 'error'
              ? mode === 'light'
                ? 'border-rose-700/35 bg-rose-700/10 text-rose-800'
                : 'border-rose-400/40 bg-rose-500/15 text-rose-300'
              : mode === 'light'
                ? 'border-emerald-700/35 bg-emerald-700/10 text-emerald-800'
                : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
          }`}
        >
          {toast.tone === 'ok' && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
          {toast.msg}
        </div>
      )}
    </SlideShell>
  );
}
