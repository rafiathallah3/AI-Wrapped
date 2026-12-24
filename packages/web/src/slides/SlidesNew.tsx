import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Bot,
  CalendarDays,
  Command,
  Flame,
  Gauge,
  Languages,
  MessageCircleHeart,
  Trophy,
} from 'lucide-react';
import { SlideShell } from '../components/SlideShell';
import { CountUp } from '../components/CountUp';
import { SLIDE_PALETTES } from '../styles/palettes';
import { formatCompactNumber } from '../utils/formatters';
import type { SlideProps } from './SlidesPart1';

/**
 * Slide 4 (NEW): Year in Pixels Heatmap Calendar + Busiest Single Day Trophy
 */
export function Slide04HeatmapCalendar({ period, mode, reducedMotion }: SlideProps) {
  const isLight = mode === 'light';
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  // Show up to the most recent 126 calendar days (18 weeks x 7 days) anchored to latest activity date
  const activityByDate = new Map(period.dailyActivity.map((d) => [d.date, d]));
  const latestDate = period.dailyActivity.length
    ? new Date(`${period.dailyActivity[period.dailyActivity.length - 1]!.date}T12:00:00`)
    : new Date();
  const totalDays = 112; // 16 weeks crisp grid
  const cells = Array.from({ length: totalDays }, (_, i) => {
    const d = new Date(latestDate.getTime() - (totalDays - 1 - i) * 86_400_000);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const key = `${y}-${m}-${day}`;
    const pt = activityByDate.get(key);
    return {
      date: key,
      tokens: pt?.tokens ?? 0,
      prompts: pt?.prompts ?? 0,
      sessions: pt?.sessions ?? 0,
    };
  });

  const maxTokens = Math.max(...cells.map((c) => c.tokens), 1);
  const hovered = hoveredIdx !== null ? cells[hoveredIdx] : null;

  const getCellColor = (tokens: number) => {
    if (tokens <= 0) return isLight ? 'rgba(20,20,24,0.07)' : 'rgba(255,255,255,0.06)';
    const ratio = tokens / maxTokens;
    if (ratio >= 0.72) return isLight ? '#059669' : '#34D399';
    if (ratio >= 0.42) return isLight ? '#10B981' : '#10B981';
    if (ratio >= 0.16) return isLight ? '#6EE7B7' : '#059669';
    return isLight ? '#A7F3D0' : '#065F46';
  };

  return (
    <SlideShell
      eyebrow="Your AI Year in Pixels"
      palette={SLIDE_PALETTES.heatmap!}
      mode={mode}
      reducedMotion={reducedMotion}
    >
      <div className={`mb-2 flex items-center gap-2 ${isLight ? 'text-emerald-700' : 'text-emerald-300'}`}>
        <CalendarDays className="h-5 w-5" />
        <span className="text-sm font-bold tracking-wider uppercase">Contribution Heatmap</span>
      </div>

      <h2 className="aw-text text-3xl font-black tracking-tight sm:text-5xl">
        <CountUp value={period.activeDays} /> days lit up · {period.longestStreakDays}d streak
      </h2>

      {period.busiestDay && (
        <div
          className={`mt-5 inline-flex flex-wrap items-center justify-center gap-3 rounded-2xl border px-5 py-3 backdrop-blur-md ${
            isLight
              ? 'border-amber-500/35 bg-amber-500/10'
              : 'border-amber-400/35 bg-amber-400/12'
          }`}
        >
          <Trophy className={`h-5 w-5 ${isLight ? 'text-amber-600' : 'text-amber-300'}`} />
          <div className="text-left">
            <div className={`text-[11px] font-bold tracking-wider uppercase ${isLight ? 'text-amber-800' : 'text-amber-200'}`}>
              Busiest Single Day · {period.busiestDay.date}
            </div>
            <div className="aw-text font-mono-tabular text-sm font-black">
              {formatCompactNumber(period.busiestDay.tokens)} tokens · {period.busiestDay.prompts} prompts
            </div>
          </div>
        </div>
      )}

      {/* 16-Week Grid */}
      <div
        className="aw-card mt-6 w-full max-w-2xl rounded-2xl p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex h-5 items-center justify-between text-xs">
          <span className="aw-text-muted font-medium">Last 16 weeks of AI momentum</span>
          {hovered ? (
            <span className="aw-pill aw-text rounded-full px-3 py-0.5 font-mono-tabular text-[11px] font-bold">
              {hovered.date} · {formatCompactNumber(hovered.tokens)} tok · {hovered.prompts} prompts
            </span>
          ) : (
            <span className="aw-text-muted text-[11px]">Hover any pixel to inspect</span>
          )}
        </div>

        <div className="grid grid-flow-col grid-rows-7 gap-1.5 sm:gap-2">
          {cells.map((c, idx) => (
            <motion.button
              key={c.date}
              type="button"
              aria-label={`${c.date}: ${formatCompactNumber(c.tokens)} tokens, ${c.prompts} prompts`}
              initial={reducedMotion ? undefined : { scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: Math.min(0.45, idx * 0.0035), duration: 0.2 }}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              onFocus={() => setHoveredIdx(idx)}
              onBlur={() => setHoveredIdx(null)}
              onClick={() => setHoveredIdx(hoveredIdx === idx ? null : idx)}
              style={{ backgroundColor: getCellColor(c.tokens) }}
              className={`aspect-square w-full cursor-pointer rounded-[4px] border-0 p-0 transition-transform ${
                hoveredIdx === idx ? 'scale-125 ring-2 ring-amber-400' : ''
              }`}
            />
          ))}
        </div>

        <div className="aw-text-muted mt-3 flex items-center justify-end gap-1.5 text-[10px]">
          <span>Quiet</span>
          {[0, 0.1, 0.3, 0.6, 0.9].map((r) => (
            <span
              key={r}
              className="h-3 w-3 rounded-[3px]"
              style={{ backgroundColor: getCellColor(r * maxTokens) }}
            />
          ))}
          <span>On Fire</span>
        </div>
      </div>
    </SlideShell>
  );
}

/**
 * Slide 10 (NEW): Session Depth & Focus Spectrum + Subagents Delegated
 */
export function Slide10SessionDepth({ period, mode, reducedMotion }: SlideProps) {
  const isLight = mode === 'light';
  const d = period.sessionDepth;
  const total = Math.max(1, d.quickSnipes + d.flowSessions + d.deepMarathons);

  const buckets = [
    {
      label: 'Quick Snipes',
      desc: '≤ 3 prompts · fast answers',
      count: d.quickSnipes,
      pct: Math.round((d.quickSnipes / total) * 100),
      color: '#38BDF8',
    },
    {
      label: 'Flow Sessions',
      desc: '4–9 prompts · steady building',
      count: d.flowSessions,
      pct: Math.round((d.flowSessions / total) * 100),
      color: '#10B981',
    },
    {
      label: 'Deep Marathons',
      desc: '10+ prompts or 45m+ · boss fights',
      count: d.deepMarathons,
      pct: Math.round((d.deepMarathons / total) * 100),
      color: '#A855F7',
    },
  ];

  return (
    <SlideShell
      eyebrow="Session Depth & Focus Spectrum"
      palette={SLIDE_PALETTES.depth!}
      mode={mode}
      reducedMotion={reducedMotion}
    >
      <div className={`mb-2 flex items-center gap-2 ${isLight ? 'text-indigo-700' : 'text-indigo-300'}`}>
        <Gauge className="h-5 w-5" />
        <span className="text-sm font-bold tracking-wider uppercase">How Deep You Go</span>
      </div>

      <h2 className="aw-text text-4xl font-black tracking-tight sm:text-6xl">{d.focusTitle}</h2>
      <p className="aw-text-secondary mt-2 max-w-xl text-base">{d.focusSubtitle}</p>

      {/* Stacked Spectrum Bar */}
      <div className="aw-card mt-7 w-full max-w-2xl rounded-2xl p-5">
        <div className="aw-track flex h-5 w-full overflow-hidden rounded-full">
          {buckets.map((b) =>
            b.count > 0 ? (
              <motion.div
                key={b.label}
                initial={{ width: 0 }}
                animate={{ width: `${Math.max(5, b.pct)}%` }}
                transition={{ duration: reducedMotion ? 0.1 : 0.75, ease: 'easeOut' }}
                style={{ backgroundColor: b.color }}
                title={`${b.label}: ${b.count} (${b.pct}%)`}
              />
            ) : null,
          )}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 text-left sm:grid-cols-3">
          {buckets.map((b) => (
            <div key={b.label} className="aw-inset rounded-xl p-3.5">
              <div className="flex items-center justify-between">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: b.color }} />
                <span className="aw-text-muted font-mono-tabular text-xs font-bold">{b.pct}%</span>
              </div>
              <div className="aw-text mt-2 font-mono-tabular text-2xl font-black">{b.count}</div>
              <div className="aw-text text-xs font-bold">{b.label}</div>
              <div className="aw-text-muted mt-0.5 text-[11px]">{b.desc}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Avg prompts + Subagents Delegated */}
      <div className="mt-4 grid w-full max-w-2xl grid-cols-2 gap-3">
        <div className="aw-card flex items-center gap-3 rounded-2xl p-4 text-left">
          <Flame className={`h-6 w-6 shrink-0 ${isLight ? 'text-amber-600' : 'text-amber-300'}`} />
          <div>
            <div className="aw-text font-mono-tabular text-xl font-black">
              {d.avgPromptsPerSession} prompts
            </div>
            <div className="aw-text-muted text-xs">Average per human session</div>
          </div>
        </div>
        <div className="aw-card flex items-center gap-3 rounded-2xl p-4 text-left">
          <Bot className={`h-6 w-6 shrink-0 ${isLight ? 'text-violet-600' : 'text-violet-300'}`} />
          <div>
            <div className="aw-text font-mono-tabular text-xl font-black">
              {period.subagentRuns} subagents
            </div>
            <div className="aw-text-muted text-xs">Autonomous workers delegated</div>
          </div>
        </div>
      </div>
    </SlideShell>
  );
}

/**
 * Slide 12 (NEW): Catchphrases, Slash Commands & Bilingual Language Mix
 */
export function Slide12CatchphrasesMix({ period, mode, reducedMotion }: SlideProps) {
  const isLight = mode === 'light';
  const { tone } = period;
  const { languageMix, topCatchphrases, topSlashCommands } = tone;

  return (
    <SlideShell
      eyebrow="Catchphrases & Language Mix"
      palette={SLIDE_PALETTES.catchphrases!}
      mode={mode}
      reducedMotion={reducedMotion}
    >
      <div className={`mb-2 flex items-center gap-2 ${isLight ? 'text-fuchsia-700' : 'text-fuchsia-300'}`}>
        <MessageCircleHeart className="h-5 w-5" />
        <span className="text-sm font-bold tracking-wider uppercase">Your Signature Prompt DNA</span>
      </div>

      <h2 className="aw-text text-3xl font-black tracking-tight sm:text-5xl">
        {languageMix.label}
      </h2>

      {/* Multi-Language Stacked Bar */}
      {(() => {
        const segGradients = [
          'from-sky-500 to-indigo-500',
          'from-fuchsia-500 to-rose-500',
          'from-emerald-500 to-teal-500',
          'from-amber-500 to-orange-500',
          'from-violet-500 to-purple-500',
        ];
        const dotColors = [
          'bg-sky-400',
          'bg-fuchsia-400',
          'bg-emerald-400',
          'bg-amber-400',
          'bg-violet-400',
        ];
        const langs =
          languageMix.languages && languageMix.languages.length > 0
            ? languageMix.languages
            : [
                { code: 'en', name: 'English', percent: languageMix.englishPercent },
                ...(languageMix.indonesianPercent > 0
                  ? [{ code: 'id', name: 'Indonesian', percent: languageMix.indonesianPercent }]
                  : []),
              ];
        return (
          <div className="aw-card mt-5 w-full max-w-2xl rounded-2xl p-5 text-left">
            <div className="mb-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-bold">
              <Languages className={`h-4 w-4 ${isLight ? 'text-sky-700' : 'text-sky-300'}`} />
              {langs.map((lang, idx) => (
                <span key={lang.code} className="aw-text flex items-center gap-1.5">
                  <span className={`inline-block h-2 w-2 rounded-full ${dotColors[idx % dotColors.length]}`} />
                  {lang.name} ({lang.percent}%)
                </span>
              ))}
            </div>
            <div className="aw-track flex h-3 w-full overflow-hidden rounded-full">
              {langs.map((lang, idx) => (
                <motion.div
                  key={lang.code}
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.max(4, lang.percent)}%` }}
                  transition={{ duration: reducedMotion ? 0.1 : 0.7 }}
                  className={`h-full bg-gradient-to-r ${segGradients[idx % segGradients.length]}`}
                />
              ))}
            </div>
          </div>
        );
      })()}

      {/* Catchphrases + Slash Commands Split */}
      <div className="mt-4 grid w-full max-w-2xl grid-cols-1 gap-4 text-left sm:grid-cols-2">
        <div className="aw-card rounded-2xl p-5">
          <div className="aw-text-muted text-xs font-bold tracking-wider uppercase">
            Most Repeated Catchphrases
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {topCatchphrases.length > 0 ? (
              topCatchphrases.map((cp, idx) => (
                <motion.span
                  key={cp.phrase}
                  initial={reducedMotion ? undefined : { opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.1 + idx * 0.06 }}
                  className="aw-pill aw-text inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold"
                >
                  <span>&ldquo;{cp.phrase}&rdquo;</span>
                  <span className={`font-mono-tabular font-black ${isLight ? 'text-fuchsia-700' : 'text-fuchsia-300'}`}>
                    ×{cp.count}
                  </span>
                </motion.span>
              ))
            ) : (
              <span className="aw-text-muted text-xs">Not enough repeated phrases yet — pure originality!</span>
            )}
          </div>
        </div>

        <div className="aw-card rounded-2xl p-5">
          <div className="aw-text-muted flex items-center gap-1.5 text-xs font-bold tracking-wider uppercase">
            <Command className="h-3.5 w-3.5" />
            Top Slash Commands
          </div>
          <div className="mt-3 flex flex-col gap-2">
            {topSlashCommands.length > 0 ? (
              topSlashCommands.slice(0, 5).map((sc) => (
                <div key={sc.command} className="aw-inset flex items-center justify-between rounded-xl px-3 py-2 text-xs">
                  <span className={`font-mono-tabular font-bold ${isLight ? 'text-emerald-700' : 'text-emerald-300'}`}>
                    {sc.command}
                  </span>
                  <span className="aw-text-secondary font-mono-tabular font-bold">{sc.count} uses</span>
                </div>
              ))
            ) : (
              <span className="aw-text-muted text-xs">Zero slash commands — pure natural language prompting.</span>
            )}
          </div>
        </div>
      </div>
    </SlideShell>
  );
}
