import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Bot,
  BookOpen,
  Coffee,
  Crown,
  Disc3,
  FolderGit2,
  Keyboard,
  Layers,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { WrappedPeriodReport } from '@ai-wrapped/core';
import type { UiThemeMode } from '../components/AnimatedBackdrop';
import { SlideShell } from '../components/SlideShell';
import { CountUp } from '../components/CountUp';
import { SLIDE_PALETTES } from '../styles/palettes';
import {
  formatCompactNumber,
  formatCurrency,
  getSourceColor,
  getSourceLabel,
} from '../utils/formatters';

export interface SlideProps {
  period: WrappedPeriodReport;
  anonymize: boolean;
  mode: UiThemeMode;
  reducedMotion: boolean;
  isDemo?: boolean;
}

export function Slide01Intro({ period, mode, reducedMotion, isDemo }: SlideProps) {
  const isLight = mode === 'light';
  return (
    <SlideShell
      eyebrow={isDemo ? `${period.label} · Demo Preview` : period.label}
      palette={SLIDE_PALETTES.intro!}
      mode={mode}
      reducedMotion={reducedMotion}
    >
      <motion.div
        initial={reducedMotion ? undefined : { scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.1, duration: 0.45 }}
        className={`mb-3 flex items-center gap-2 ${isLight ? 'text-emerald-700' : 'text-emerald-300'}`}
      >
        <Sparkles className="h-5 w-5" />
        <span className="text-sm font-bold tracking-wider uppercase">Your AI Coding Era, Unwrapped</span>
      </motion.div>

      <h1
        className={`max-w-3xl bg-clip-text text-5xl font-black tracking-tight text-transparent sm:text-7xl ${
          isLight
            ? 'bg-gradient-to-br from-slate-950 via-emerald-800 to-indigo-700'
            : 'bg-gradient-to-br from-white via-emerald-100 to-indigo-300'
        }`}
      >
        <CountUp value={period.activeDays} /> active days.
      </h1>

      <p className="aw-text-secondary mt-5 max-w-xl text-lg sm:text-xl">
        Across <span className="aw-text font-bold">{period.humanSessions.toLocaleString()}</span> sessions,{' '}
        <span className="aw-text font-bold">{period.totalPrompts.toLocaleString()}</span> prompts, and{' '}
        <span className={`font-bold ${isLight ? 'text-emerald-700' : 'text-emerald-300'}`}>
          {period.distinctProjects}
        </span>{' '}
        projects.
      </p>

      {period.subagentRuns > 0 && (
        <div
          className={`mt-4 inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-bold ${
            isLight
              ? 'border-violet-600/25 bg-violet-600/10 text-violet-800'
              : 'border-violet-400/30 bg-violet-400/12 text-violet-200'
          }`}
        >
          <Bot className="h-3.5 w-3.5" />+ {period.subagentRuns} background subagents delegated
        </div>
      )}

      <div className="mt-8 flex flex-wrap items-center justify-center gap-2.5">
        {period.sourceShare.map((s, idx) => (
          <motion.div
            key={s.source}
            initial={reducedMotion ? undefined : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.22 + idx * 0.07 }}
            className="aw-pill aw-text flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold"
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: getSourceColor(s.source) }} />
            <span>{getSourceLabel(s.source)}</span>
            <span className="aw-text-muted font-mono-tabular text-xs">{s.sessions}</span>
          </motion.div>
        ))}
      </div>

      <p className="aw-text-muted mt-9 text-xs tracking-wider uppercase">
        Use ← / → keys or tap sides · Toggle Light Mode or Music in top bar
      </p>
    </SlideShell>
  );
}

export function Slide02TokensValue({ period, mode, reducedMotion }: SlideProps) {
  const isLight = mode === 'light';
  const t = period.tokens;
  const eq = period.equivalencies;
  const segments = [
    { label: 'Cache Reads', value: t.cacheRead, color: '#10B981' },
    { label: 'Fresh Input', value: t.input, color: '#0EA5E9' },
    { label: 'Cache Writes', value: t.cacheWrite, color: '#8B5CF6' },
    { label: 'Output + Thinking', value: t.output + t.reasoning, color: '#F97316' },
  ].filter((s) => s.value > 0);
  const total = t.total || 1;

  return (
    <SlideShell
      eyebrow="Token Telemetry & Equivalencies"
      palette={SLIDE_PALETTES.tokens!}
      mode={mode}
      reducedMotion={reducedMotion}
    >
      <p className="aw-text-secondary text-base font-medium">You moved a grand total of</p>
      <div
        className={`mt-1 bg-clip-text text-6xl font-black tracking-tight text-transparent tabular-nums sm:text-8xl ${
          isLight
            ? 'bg-gradient-to-r from-emerald-700 via-sky-700 to-violet-700'
            : 'bg-gradient-to-r from-emerald-300 via-sky-300 to-violet-300'
        }`}
      >
        <CountUp value={t.total} format={(v) => formatCompactNumber(Math.round(v))} />
      </div>
      <p className="aw-text-muted text-xs font-bold tracking-widest uppercase">
        tokens · Est. API Value{' '}
        <span className={isLight ? 'text-emerald-700' : 'text-emerald-300'}>
          {formatCurrency(period.estimatedApiValueUsd)}
        </span>
      </p>

      {/* Fun Real-World Equivalencies Grid */}
      <div className="mt-6 grid w-full max-w-2xl grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="aw-card rounded-2xl p-4 text-left">
          <Keyboard className={`h-4 w-4 ${isLight ? 'text-emerald-600' : 'text-emerald-300'}`} />
          <div className="aw-text mt-2 font-mono-tabular text-2xl font-black">
            {eq.typingHoursSaved.toLocaleString()}h
          </div>
          <div className="aw-text-muted text-[11px]">Typing time saved</div>
        </div>
        <div className="aw-card rounded-2xl p-4 text-left">
          <Coffee className={`h-4 w-4 ${isLight ? 'text-amber-600' : 'text-amber-300'}`} />
          <div className="aw-text mt-2 font-mono-tabular text-2xl font-black">
            {eq.icedCoffees.toLocaleString()}
          </div>
          <div className="aw-text-muted text-[11px]">Iced coffees worth</div>
        </div>
        <div className="aw-card rounded-2xl p-4 text-left">
          <BookOpen className={`h-4 w-4 ${isLight ? 'text-sky-600' : 'text-sky-300'}`} />
          <div className="aw-text mt-2 font-mono-tabular text-2xl font-black">
            {eq.lotrTrilogies.toLocaleString()}x
          </div>
          <div className="aw-text-muted text-[11px]">LoTR trilogies</div>
        </div>
        <div className="aw-card rounded-2xl p-4 text-left">
          <Disc3 className={`h-4 w-4 ${isLight ? 'text-violet-600' : 'text-violet-300'}`} />
          <div className="aw-text mt-2 font-mono-tabular text-2xl font-black">
            {eq.floppyDisks.toLocaleString()}
          </div>
          <div className="aw-text-muted text-[11px]">1.44MB floppies</div>
        </div>
      </div>

      {/* Token Breakdown Bar */}
      <div className="aw-card mt-4 w-full max-w-2xl rounded-2xl p-5">
        <div className="aw-track flex h-3.5 w-full overflow-hidden rounded-full">
          {segments.map((seg) => (
            <motion.div
              key={seg.label}
              initial={{ width: 0 }}
              animate={{ width: `${Math.max(2, (seg.value / total) * 100)}%` }}
              transition={{ duration: reducedMotion ? 0.1 : 0.8, ease: 'easeOut' }}
              style={{ backgroundColor: seg.color }}
              title={`${seg.label}: ${formatCompactNumber(seg.value)}`}
            />
          ))}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 text-left sm:grid-cols-4">
          {segments.map((seg) => (
            <div key={seg.label}>
              <div className="aw-text-muted flex items-center gap-1.5 text-xs">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: seg.color }} />
                {seg.label}
              </div>
              <div className="aw-text mt-0.5 font-mono-tabular text-sm font-bold">
                {formatCompactNumber(seg.value)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </SlideShell>
  );
}

export function Slide03CacheWizard({ period, mode, reducedMotion }: SlideProps) {
  const isLight = mode === 'light';
  const pct = Math.min(100, Math.max(0, period.cacheHitRatePercent));
  const radius = 84;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (pct / 100) * circumference;

  return (
    <SlideShell
      eyebrow="Cache & Cost Wizard"
      palette={SLIDE_PALETTES.cache!}
      mode={mode}
      reducedMotion={reducedMotion}
    >
      <div className="relative flex items-center justify-center">
        <svg className="h-52 w-52 -rotate-90" viewBox="0 0 200 200">
          <circle
            cx="100"
            cy="100"
            r={radius}
            fill="none"
            stroke={isLight ? 'rgba(20,20,24,0.1)' : 'rgba(255,255,255,0.08)'}
            strokeWidth="14"
          />
          <motion.circle
            cx="100"
            cy="100"
            r={radius}
            fill="none"
            stroke="url(#cacheGrad)"
            strokeWidth="14"
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset }}
            transition={{ duration: reducedMotion ? 0.1 : 1.05, ease: [0.22, 1, 0.36, 1] }}
          />
          <defs>
            <linearGradient id="cacheGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#10B981" />
              <stop offset="100%" stopColor="#0EA5E9" />
            </linearGradient>
          </defs>
        </svg>
        <div className="absolute flex flex-col items-center">
          <span className="aw-text text-5xl font-black tabular-nums">{pct}%</span>
          <span
            className={`text-[11px] font-bold tracking-widest uppercase ${
              isLight ? 'text-emerald-700' : 'text-emerald-300'
            }`}
          >
            Cache Hit Rate
          </span>
        </div>
      </div>

      <h2 className="aw-text mt-5 text-3xl font-black tracking-tight sm:text-5xl">
        {period.cacheBadgeTitle}
      </h2>
      <p className="aw-text-secondary mt-3 max-w-lg text-base">{period.cacheBadgeSubtitle}</p>

      <div
        className={`mt-7 inline-flex items-center gap-3 rounded-2xl border px-6 py-4 backdrop-blur-md ${
          isLight
            ? 'border-emerald-600/30 bg-emerald-600/10'
            : 'border-emerald-400/30 bg-emerald-400/10'
        }`}
      >
        <Zap className={`h-6 w-6 ${isLight ? 'text-emerald-600' : 'text-emerald-300'}`} />
        <div className="text-left">
          <div
            className={`text-xs font-bold tracking-wider uppercase ${
              isLight ? 'text-emerald-800' : 'text-emerald-200/80'
            }`}
          >
            Estimated Savings vs Uncached Input
          </div>
          <div
            className={`text-2xl font-black tabular-nums ${
              isLight ? 'text-emerald-700' : 'text-emerald-300'
            }`}
          >
            ~{formatCurrency(period.estimatedCacheSavingsUsd)} saved
          </div>
        </div>
      </div>
    </SlideShell>
  );
}

export function Slide05TopProjects({ period, anonymize, mode, reducedMotion }: SlideProps) {
  const isLight = mode === 'light';
  const projects = period.topProjects.slice(0, 5);

  return (
    <SlideShell
      eyebrow={`Top Projects · ${period.distinctProjects} Built`}
      palette={SLIDE_PALETTES.projects!}
      mode={mode}
      reducedMotion={reducedMotion}
    >
      <h2 className="aw-text text-3xl font-black tracking-tight sm:text-5xl">
        Where you leaned on AI most
      </h2>
      <p className="aw-text-muted mt-2 text-sm">
        {anonymize
          ? 'NDA Mode ON — real repository names replaced with deterministic codenames.'
          : 'Real projects & dotfiles only (temp/OS folders cleanly filtered out).'}
      </p>

      <div className="mt-7 flex w-full max-w-2xl flex-col gap-3">
        {projects.map((proj, idx) => {
          const displayName = anonymize ? proj.codename : proj.name;
          return (
            <motion.div
              key={proj.pathHash}
              initial={reducedMotion ? undefined : { opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.08 + idx * 0.07 }}
              className={`aw-card relative overflow-hidden rounded-2xl p-4 text-left ${
                idx === 0
                  ? isLight
                    ? '!border-amber-500/50 bg-gradient-to-r from-amber-200/60 via-rose-100/50 to-white/90'
                    : '!border-amber-400/45 bg-gradient-to-r from-amber-500/15 via-rose-500/10 to-white/[0.04]'
                  : ''
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-mono-tabular text-sm font-black ${
                      idx === 0
                        ? 'bg-amber-400 text-slate-950'
                        : 'aw-pill aw-text-secondary'
                    }`}
                  >
                    #{idx + 1}
                  </div>
                  <div className="min-w-0">
                    <div className="aw-text flex items-center gap-2 truncate text-lg font-bold">
                      <FolderGit2 className="aw-text-muted h-4 w-4 shrink-0" />
                      <span className="truncate">{displayName}</span>
                    </div>
                    <div className="aw-text-muted mt-0.5 flex flex-wrap items-center gap-2 text-xs">
                      <span>{proj.sessions} sessions</span>
                      <span>·</span>
                      <span>{proj.topLanguage}</span>
                      <span>·</span>
                      <span style={{ color: getSourceColor(proj.dominantSource) }} className="font-semibold">
                        {getSourceLabel(proj.dominantSource)}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="aw-text font-mono-tabular text-base font-bold">
                    {formatCompactNumber(proj.totalTokens)}
                  </div>
                  <div className="aw-text-muted text-xs">{proj.sharePercent}% share</div>
                </div>
              </div>
              <div className="aw-track mt-3 h-1.5 w-full overflow-hidden rounded-full">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.max(4, proj.sharePercent)}%` }}
                  transition={{ delay: 0.2 + idx * 0.07, duration: reducedMotion ? 0.1 : 0.6 }}
                  className="h-full rounded-full"
                  style={{ backgroundColor: idx === 0 ? '#F59E0B' : getSourceColor(proj.dominantSource) }}
                />
              </div>
            </motion.div>
          );
        })}
        {projects.length === 0 && (
          <div className="aw-card aw-text-muted rounded-2xl p-6">
            No project attributions found in this period yet.
          </div>
        )}
      </div>
    </SlideShell>
  );
}

export function Slide06Languages({ period, mode, reducedMotion }: SlideProps) {
  const isLight = mode === 'light';
  const langs = period.topLanguages.slice(0, 6);
  const crown = langs[0];

  return (
    <SlideShell
      eyebrow="Language Breakdown"
      palette={SLIDE_PALETTES.languages!}
      mode={mode}
      reducedMotion={reducedMotion}
    >
      <p className="aw-text-secondary text-base">Your #1 AI-assisted language was</p>
      <h2 className="aw-text mt-1 flex items-center gap-3 text-5xl font-black tracking-tight sm:text-7xl">
        {crown && (
          <span
            className="inline-block h-5 w-5 rounded-full shadow-lg sm:h-6 sm:w-6"
            style={{ backgroundColor: crown.color }}
          />
        )}
        {crown?.language ?? 'Polyglot'}
      </h2>
      {crown && (
        <p className={`mt-2 text-lg font-bold ${isLight ? 'text-sky-700' : 'text-sky-300'}`}>
          {crown.sharePercent}% of all files edited &amp; code blocks generated
        </p>
      )}

      {langs.length > 0 && (
        <div className="mt-8 w-full max-w-2xl">
          <div className="aw-card flex h-5 w-full overflow-hidden rounded-full p-0.5">
            {langs.map((l, i) => (
              <motion.div
                key={l.language}
                initial={{ width: 0 }}
                animate={{ width: `${Math.max(3, l.sharePercent)}%` }}
                transition={{ delay: 0.12 + i * 0.05, duration: reducedMotion ? 0.1 : 0.7 }}
                className="h-full first:rounded-l-full last:rounded-r-full"
                style={{ backgroundColor: l.color }}
                title={`${l.language}: ${l.sharePercent}%`}
              />
            ))}
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {langs.map((l, i) => (
              <motion.div
                key={l.language}
                initial={reducedMotion ? undefined : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.16 + i * 0.05 }}
                className="aw-card flex items-center justify-between rounded-xl px-4 py-3 text-left"
              >
                <div className="flex items-center gap-2.5">
                  <span className="h-3 w-3 rounded-full" style={{ backgroundColor: l.color }} />
                  <span className="aw-text font-semibold">{l.language}</span>
                </div>
                <span className="aw-text-secondary font-mono-tabular text-sm font-bold">{l.sharePercent}%</span>
              </motion.div>
            ))}
          </div>
        </div>
      )}
    </SlideShell>
  );
}

export function Slide07ModelEra({ period, mode, reducedMotion }: SlideProps) {
  const isLight = mode === 'light';
  const maxMonthTokens = Math.max(...period.monthlyEra.map((m) => m.totalTokens), 1);
  const [hoveredMonth, setHoveredMonth] = useState<number | null>(null);
  const visibleMonths = period.monthlyEra.slice(-12);
  const activeHover = hoveredMonth !== null ? visibleMonths[hoveredMonth] : null;

  return (
    <SlideShell
      eyebrow="Agent & Model Era Timeline"
      palette={SLIDE_PALETTES.era!}
      mode={mode}
      reducedMotion={reducedMotion}
    >
      <h2 className="aw-text text-3xl font-black tracking-tight sm:text-5xl">{period.eraHeadline}</h2>

      {period.mostLoyalModel && (
        <div
          className={`mt-5 inline-flex items-center gap-3 rounded-2xl border px-5 py-3 backdrop-blur-md ${
            isLight
              ? 'border-violet-600/25 bg-violet-600/10'
              : 'border-violet-400/30 bg-violet-500/12'
          }`}
        >
          <Crown className={`h-5 w-5 ${isLight ? 'text-amber-600' : 'text-amber-300'}`} />
          <div className="text-left">
            <div
              className={`text-[11px] font-bold tracking-wider uppercase ${
                isLight ? 'text-violet-800' : 'text-violet-200/80'
              }`}
            >
              Most Loyal Sidekick
            </div>
            <div className="aw-text text-lg font-bold">
              {period.mostLoyalModel.displayName}{' '}
              <span className="aw-text-muted text-sm font-normal">
                ({period.mostLoyalModel.sharePercent}% of tokens)
              </span>
            </div>
          </div>
        </div>
      )}

      {visibleMonths.length > 0 && (
        <div
          className="aw-card mt-6 w-full max-w-3xl rounded-2xl p-5"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mb-3 flex h-5 items-center justify-between text-xs">
            <span className="aw-text-muted font-medium">Hover any month to inspect model &amp; tokens</span>
            {activeHover && (
              <span className="aw-pill aw-text rounded-full px-3 py-0.5 font-mono-tabular text-[11px] font-bold">
                {activeHover.label} · {formatCompactNumber(activeHover.totalTokens)} tokens · {activeHover.dominantModel}
              </span>
            )}
          </div>

          <div className="flex h-44 items-end justify-between gap-2 sm:gap-3">
            {visibleMonths.map((m, idx) => {
              const heightPct = Math.max(14, Math.round((m.totalTokens / maxMonthTokens) * 100));
              const srcEntries = Object.entries(m.bySource).sort((a, b) => b[1] - a[1]);
              const isHot = hoveredMonth === idx;
              return (
                <button
                  key={m.month}
                  type="button"
                  aria-label={`${m.label}: ${formatCompactNumber(m.totalTokens)} tokens`}
                  onMouseEnter={() => setHoveredMonth(idx)}
                  onMouseLeave={() => setHoveredMonth(null)}
                  onFocus={() => setHoveredMonth(idx)}
                  onBlur={() => setHoveredMonth(null)}
                  onClick={() => setHoveredMonth(hoveredMonth === idx ? null : idx)}
                  className="flex h-full flex-1 cursor-pointer flex-col items-center justify-end gap-2 border-0 bg-transparent p-0"
                >
                  <motion.div
                    initial={{ height: 0 }}
                    animate={{ height: `${heightPct}%` }}
                    transition={{ delay: 0.08 + idx * 0.04, duration: reducedMotion ? 0.1 : 0.6 }}
                    className={`aw-track flex w-full max-w-[44px] flex-col-reverse overflow-hidden rounded-t-lg transition-transform ${
                      isHot ? 'scale-105 ring-2 ring-emerald-400' : ''
                    }`}
                  >
                    {srcEntries.map(([src, val]) => (
                      <div
                        key={src}
                        style={{
                          height: `${Math.max(8, (val / (m.totalTokens || 1)) * 100)}%`,
                          backgroundColor: getSourceColor(src),
                        }}
                      />
                    ))}
                  </motion.div>
                  <span className={`text-[11px] font-semibold ${isHot ? 'aw-text' : 'aw-text-muted'}`}>
                    {m.label}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-4 border-t border-[var(--border-subtle)] pt-3">
            {period.sourceShare.map((s) => (
              <div key={s.source} className="aw-text-secondary flex items-center gap-1.5 text-xs font-medium">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: getSourceColor(s.source) }} />
                <span>{getSourceLabel(s.source)}</span>
                <span className="aw-text-muted font-mono-tabular">{s.sharePercent}%</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {period.topModels.length > 1 && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs">
          <Layers className="aw-text-muted h-3.5 w-3.5" />
          {period.topModels.slice(0, 4).map((m) => (
            <span key={`${m.source}-${m.model}`} className="aw-pill aw-text rounded-lg px-2.5 py-1 font-medium">
              {m.displayName} · {m.sharePercent}%
            </span>
          ))}
        </div>
      )}
    </SlideShell>
  );
}
