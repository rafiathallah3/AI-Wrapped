import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  BookOpen,
  Bot,
  Clock,
  Compass,
  Eye,
  EyeOff,
  FileCode2,
  Flame,
  Globe,
  HeartHandshake,
  MessageSquare,
  MessageSquareQuote,
  Plug,
  Search,
  Sparkles,
  Terminal,
  Wrench,
} from 'lucide-react';
import type { ToolCategory } from '@ai-wrapped/core';
import { SlideShell } from '../components/SlideShell';
import { CountUp } from '../components/CountUp';
import { ConfettiBurst } from '../components/ConfettiBurst';
import { SLIDE_PALETTES } from '../styles/palettes';
import {
  formatCompactNumber,
  formatDuration,
  getSourceLabel,
} from '../utils/formatters';
import type { SlideProps } from './SlidesPart1';

function renderToolPersonalityIcon(category?: ToolCategory) {
  switch (category) {
    case 'shell':
      return <Terminal className="h-7 w-7" />;
    case 'file_edit':
      return <FileCode2 className="h-7 w-7" />;
    case 'file_read':
      return <BookOpen className="h-7 w-7" />;
    case 'search':
      return <Search className="h-7 w-7" />;
    case 'planning':
      return <Compass className="h-7 w-7" />;
    case 'mcp':
      return <Plug className="h-7 w-7" />;
    case 'agent':
      return <Bot className="h-7 w-7" />;
    case 'web':
      return <Globe className="h-7 w-7" />;
    case 'other':
      return <Wrench className="h-7 w-7" />;
    default:
      return <MessageSquare className="h-7 w-7" />;
  }
}

/**
 * Slide 8: Tool-Use Personality (includes Planning, MCP, Agent, etc.)
 */
export function Slide08ToolPersonality({ period, mode, reducedMotion }: SlideProps) {
  const isLight = mode === 'light';
  const tools = period.toolBreakdown.slice(0, 7);
  const topCategory = period.toolBreakdown[0]?.category;

  return (
    <SlideShell
      eyebrow="Tool-Use Personality"
      palette={SLIDE_PALETTES.tools!}
      mode={mode}
      reducedMotion={reducedMotion}
    >
      <div
        className={`mb-3 inline-flex h-14 w-14 items-center justify-center rounded-2xl border ${
          isLight
            ? 'border-cyan-600/30 bg-cyan-600/12 text-cyan-700'
            : 'border-cyan-400/30 bg-cyan-400/12 text-cyan-300'
        }`}
      >
        {renderToolPersonalityIcon(topCategory)}
      </div>

      <h2 className="aw-text text-4xl font-black tracking-tight sm:text-6xl">
        {period.toolPersonalityTitle}
      </h2>
      <p className="aw-text-secondary mt-3 max-w-xl text-base">{period.toolPersonalitySubtitle}</p>

      <div className="aw-card mt-7 w-full max-w-2xl rounded-2xl p-5 text-left">
        <div className="mb-4 flex items-center justify-between text-xs font-bold tracking-wider uppercase">
          <span className="aw-text-muted">Agent Tool Invocations</span>
          <span className={`font-mono-tabular ${isLight ? 'text-cyan-700' : 'text-cyan-300'}`}>
            {period.totalToolCalls.toLocaleString()} total calls
          </span>
        </div>

        <div className="flex flex-col gap-3">
          {tools.map((t, idx) => (
            <div key={t.category}>
              <div className="mb-1 flex items-center justify-between text-sm">
                <span className="aw-text font-semibold">{t.label}</span>
                <span className="aw-text-secondary font-mono-tabular text-xs font-semibold">
                  {t.count.toLocaleString()} ({t.sharePercent}%)
                </span>
              </div>
              <div className="aw-track h-2.5 w-full overflow-hidden rounded-full">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.max(3, t.sharePercent)}%` }}
                  transition={{ delay: 0.1 + idx * 0.06, duration: reducedMotion ? 0.1 : 0.65 }}
                  className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-400"
                />
              </div>
            </div>
          ))}
          {tools.length === 0 && (
            <div className="aw-text-muted text-sm">No tool calls recorded in these transcripts.</div>
          )}
        </div>
      </div>
    </SlideShell>
  );
}

/**
 * Slide 9 (UPGRADED): Coding Rhythm — 24h Clock + Weekday Warrior + Hover Tooltips
 */
export function Slide09CodingRhythm({ period, mode, reducedMotion }: SlideProps) {
  const isLight = mode === 'light';
  const maxHour = Math.max(...period.hourlyDistribution, 1);
  const maxWeekday = Math.max(...period.weekdayBreakdown.map((w) => w.prompts), 1);
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);

  return (
    <SlideShell
      eyebrow={`Coding Rhythm · ${period.weekdayBadge}`}
      palette={SLIDE_PALETTES.rhythm!}
      mode={mode}
      reducedMotion={reducedMotion}
    >
      <h2 className="aw-text text-3xl font-black tracking-tight sm:text-5xl">
        {period.chronotypeBadge}
      </h2>
      <p className="aw-text-secondary mt-2 max-w-xl text-sm sm:text-base">{period.chronotypeSubtitle}</p>

      <div className="mt-5 grid w-full max-w-3xl grid-cols-3 gap-3">
        <div className="aw-card rounded-2xl p-3.5">
          <Clock className={`mx-auto h-4 w-4 ${isLight ? 'text-amber-600' : 'text-amber-300'}`} />
          <div className="aw-text mt-1.5 text-xl font-black sm:text-2xl">{period.peakHourLabel}</div>
          <div className="aw-text-muted text-[11px]">Peak Hour</div>
        </div>
        <div className="aw-card rounded-2xl p-3.5">
          <Flame className={`mx-auto h-4 w-4 ${isLight ? 'text-rose-600' : 'text-rose-400'}`} />
          <div className="aw-text mt-1.5 text-xl font-black tabular-nums sm:text-2xl">
            <CountUp value={period.longestStreakDays} />d
          </div>
          <div className="aw-text-muted text-[11px]">Longest Streak</div>
        </div>
        <div className="aw-card rounded-2xl p-3.5">
          <Sparkles className={`mx-auto h-4 w-4 ${isLight ? 'text-fuchsia-600' : 'text-fuchsia-300'}`} />
          <div className="aw-text mt-1.5 text-xl font-black sm:text-2xl">{period.peakWeekday}</div>
          <div className="aw-text-muted text-[11px]">{period.weekendPercent}% weekend share</div>
        </div>
      </div>

      {/* Dual Interactive Charts: 24h Clock + Mon-Sun Weekday Bars */}
      <div
        className="mt-5 grid w-full max-w-3xl grid-cols-1 gap-4 sm:grid-cols-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 24-Hour Clock */}
        <div className="aw-card rounded-2xl p-4 sm:col-span-3">
          <div className="mb-2 flex h-5 items-center justify-between text-[11px]">
            <span className="aw-text-muted font-semibold">24-Hour Rhythm</span>
            {hoveredHour !== null ? (
              <span className="aw-pill aw-text rounded-full px-2.5 py-0.5 font-mono-tabular font-bold">
                {hoveredHour}:00 · {period.hourlyDistribution[hoveredHour]} prompts
              </span>
            ) : (
              <span className={isLight ? 'font-semibold text-amber-700' : 'text-amber-300'}>
                {period.lateNightPercent}% after midnight
              </span>
            )}
          </div>
          <div className="flex h-28 items-end gap-1">
            {period.hourlyDistribution.map((count, h) => {
              const pct = Math.max(7, Math.round((count / maxHour) * 100));
              const isPeak = h === period.peakHour;
              const isLate = h >= 0 && h <= 4;
              const isHot = hoveredHour === h;
              return (
                <button
                  key={h}
                  type="button"
                  aria-label={`Hour ${h}:00 — ${count} prompts`}
                  onMouseEnter={() => setHoveredHour(h)}
                  onMouseLeave={() => setHoveredHour(null)}
                  onFocus={() => setHoveredHour(h)}
                  onBlur={() => setHoveredHour(null)}
                  onClick={() => setHoveredHour(hoveredHour === h ? null : h)}
                  className="flex h-full flex-1 cursor-pointer flex-col items-center justify-end border-0 bg-transparent p-0"
                >
                  <motion.div
                    initial={{ height: 0 }}
                    animate={{ height: `${pct}%` }}
                    transition={{ delay: 0.04 + h * 0.015, duration: reducedMotion ? 0.1 : 0.45 }}
                    className={`w-full rounded-t-sm transition-transform ${
                      isHot ? 'scale-x-125 ring-2 ring-emerald-400' : ''
                    } ${
                      isPeak
                        ? 'bg-gradient-to-t from-amber-500 to-rose-500'
                        : isLate
                          ? 'bg-fuchsia-500/75'
                          : isLight
                            ? 'bg-slate-400/60'
                            : 'bg-white/25'
                    }`}
                  />
                </button>
              );
            })}
          </div>
          <div className="aw-text-muted mt-1.5 flex justify-between font-mono-tabular text-[10px]">
            <span>12A</span>
            <span>6A</span>
            <span>12P</span>
            <span>6P</span>
            <span>11P</span>
          </div>
        </div>

        {/* Mon-Sun Weekday Chart */}
        <div className="aw-card rounded-2xl p-4 sm:col-span-2">
          <div className="mb-2 flex h-5 items-center justify-between text-[11px]">
            <span className="aw-text-muted font-semibold">Mon–Sun</span>
            {hoveredDay !== null && period.weekdayBreakdown[hoveredDay] ? (
              <span className="aw-pill aw-text rounded-full px-2 py-0.5 font-mono-tabular font-bold">
                {period.weekdayBreakdown[hoveredDay]!.short}: {period.weekdayBreakdown[hoveredDay]!.prompts}
              </span>
            ) : (
              <span className={isLight ? 'font-semibold text-fuchsia-700' : 'text-fuchsia-300'}>
                {period.weekdayBadge}
              </span>
            )}
          </div>
          <div className="flex h-28 items-end justify-between gap-1.5">
            {period.weekdayBreakdown.map((wd, idx) => {
              const pct = Math.max(10, Math.round((wd.prompts / maxWeekday) * 100));
              const isWeekend = wd.short === 'Sat' || wd.short === 'Sun';
              const isHot = hoveredDay === idx;
              return (
                <button
                  key={wd.short}
                  type="button"
                  aria-label={`${wd.short}: ${wd.prompts} prompts`}
                  onMouseEnter={() => setHoveredDay(idx)}
                  onMouseLeave={() => setHoveredDay(null)}
                  onFocus={() => setHoveredDay(idx)}
                  onBlur={() => setHoveredDay(null)}
                  onClick={() => setHoveredDay(hoveredDay === idx ? null : idx)}
                  className="flex h-full flex-1 cursor-pointer flex-col items-center justify-end gap-1 border-0 bg-transparent p-0"
                >
                  <motion.div
                    initial={{ height: 0 }}
                    animate={{ height: `${pct}%` }}
                    transition={{ delay: 0.08 + idx * 0.04, duration: reducedMotion ? 0.1 : 0.5 }}
                    className={`w-full rounded-t-md transition-transform ${
                      isHot ? 'scale-105 ring-2 ring-emerald-400' : ''
                    } ${
                      isWeekend
                        ? 'bg-gradient-to-t from-fuchsia-500 to-amber-400'
                        : isLight
                          ? 'bg-indigo-500/70'
                          : 'bg-sky-400/60'
                    }`}
                  />
                  <span className={`font-mono-tabular text-[10px] font-bold ${isHot ? 'aw-text' : 'aw-text-muted'}`}>
                    {wd.short[0]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </SlideShell>
  );
}

/**
 * Slide 11: Tone & Politeness Meter
 */
export function Slide11ToneMeter({ period, mode, reducedMotion }: SlideProps) {
  const isLight = mode === 'light';
  const { tone } = period;

  return (
    <SlideShell
      eyebrow="How You Talk to AI"
      palette={SLIDE_PALETTES.tone!}
      mode={mode}
      reducedMotion={reducedMotion}
    >
      <div className={`flex items-center gap-2 ${isLight ? 'text-emerald-700' : 'text-emerald-300'}`}>
        <HeartHandshake className="h-5 w-5" />
        <span className="text-sm font-bold tracking-wider uppercase">Politeness &amp; Prompting Tone</span>
      </div>

      <h2 className="aw-text mt-2 text-3xl font-black tracking-tight sm:text-5xl">
        {tone.politenessLabel}
      </h2>

      <div className="aw-card mt-6 w-full max-w-xl rounded-2xl p-5">
        <div className="flex items-end justify-between">
          <span className="aw-text-muted text-xs font-bold tracking-wider uppercase">Politeness Score</span>
          <span className={`text-4xl font-black tabular-nums ${isLight ? 'text-emerald-700' : 'text-emerald-300'}`}>
            <CountUp value={tone.politenessScore} />
            <span className="aw-text-muted text-lg">/100</span>
          </span>
        </div>
        <div className="aw-track mt-3 h-3.5 w-full overflow-hidden rounded-full">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${tone.politenessScore}%` }}
            transition={{ duration: reducedMotion ? 0.1 : 0.9, ease: 'easeOut' }}
            className="h-full rounded-full bg-gradient-to-r from-rose-500 via-amber-400 to-emerald-500"
          />
        </div>

        <div className="mt-5 grid grid-cols-4 gap-2 text-center">
          <div className="aw-inset rounded-xl p-2.5">
            <div className={`font-mono-tabular text-xl font-black ${isLight ? 'text-emerald-700' : 'text-emerald-300'}`}>
              {tone.pleaseCount}
            </div>
            <div className="aw-text-muted text-[11px]">&quot;please&quot;</div>
          </div>
          <div className="aw-inset rounded-xl p-2.5">
            <div className={`font-mono-tabular text-xl font-black ${isLight ? 'text-sky-700' : 'text-sky-300'}`}>
              {tone.thanksCount}
            </div>
            <div className="aw-text-muted text-[11px]">&quot;thanks&quot;</div>
          </div>
          <div className="aw-inset rounded-xl p-2.5">
            <div className={`font-mono-tabular text-xl font-black ${isLight ? 'text-amber-700' : 'text-amber-300'}`}>
              {tone.urgencySpikes}
            </div>
            <div className="aw-text-muted text-[11px]">panic spikes</div>
          </div>
          <div className="aw-inset rounded-xl p-2.5">
            <div className={`font-mono-tabular text-xl font-black ${isLight ? 'text-violet-700' : 'text-violet-300'}`}>
              {tone.avgPromptWords}
            </div>
            <div className="aw-text-muted text-[11px]">avg words</div>
          </div>
        </div>
      </div>

      <div className="aw-card mt-5 max-w-xl rounded-2xl px-5 py-4">
        <div className={`text-xs font-bold tracking-wider uppercase ${isLight ? 'text-amber-700' : 'text-amber-300'}`}>
          Prompting Style · {tone.promptingStyle}
        </div>
        <p className="aw-text-secondary mt-1 text-sm">{tone.promptingStyleDescription}</p>
        {tone.topKeywords.length > 0 && (
          <div className="mt-3 flex flex-wrap justify-center gap-1.5">
            {tone.topKeywords.slice(0, 6).map((kw) => (
              <span
                key={kw.word}
                className="aw-pill aw-text-secondary rounded-full px-2.5 py-0.5 font-mono-tabular text-xs font-medium"
              >
                #{kw.word}
              </span>
            ))}
          </div>
        )}
      </div>
    </SlideShell>
  );
}

/**
 * Slide 13: Longest Debugging Spiral (human sessions only!)
 */
export function Slide13DebugSpiral({ period, anonymize, mode, reducedMotion }: SlideProps) {
  const isLight = mode === 'light';
  const spiral = period.longestSpiral;

  return (
    <SlideShell
      eyebrow="Longest Debugging Spiral"
      palette={SLIDE_PALETTES.spiral!}
      mode={mode}
      reducedMotion={reducedMotion}
    >
      {spiral ? (
        <>
          <div
            className={`mb-3 inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-xs font-bold ${
              isLight
                ? 'border-rose-600/30 bg-rose-600/12 text-rose-700'
                : 'border-rose-400/30 bg-rose-500/15 text-rose-200'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            {spiral.isLateNight ? 'Late-Night Boss Fight' : 'Human Marathon Session'}
          </div>

          <h2 className="aw-text text-5xl font-black tracking-tight sm:text-7xl">
            {formatDuration(spiral.durationMinutes)}
          </h2>
          <p className="aw-text-secondary mt-2 text-lg">
            inside{' '}
            <span className="aw-text font-bold">
              {anonymize ? spiral.projectCodename : spiral.projectName}
            </span>{' '}
            with {getSourceLabel(spiral.source)}
          </p>

          <div className="mt-8 grid w-full max-w-xl grid-cols-3 gap-3">
            <div className="aw-card rounded-2xl p-4">
              <div className={`text-3xl font-black tabular-nums ${isLight ? 'text-rose-600' : 'text-rose-300'}`}>
                {spiral.turns}
              </div>
              <div className="aw-text-muted mt-1 text-xs">Total Turns</div>
            </div>
            <div className="aw-card rounded-2xl p-4">
              <div className={`text-3xl font-black tabular-nums ${isLight ? 'text-amber-600' : 'text-amber-300'}`}>
                {spiral.userPrompts}
              </div>
              <div className="aw-text-muted mt-1 text-xs">Your Prompts</div>
            </div>
            <div className="aw-card rounded-2xl p-4">
              <div className="aw-text text-3xl font-black tabular-nums">
                {formatCompactNumber(spiral.totalTokens)}
              </div>
              <div className="aw-text-muted mt-1 text-xs">Tokens Burned</div>
            </div>
          </div>

          <p className="aw-text-muted mt-6 text-xs">
            Started {new Date(spiral.startedAt).toLocaleString()} · You survived to commit another day.
          </p>
        </>
      ) : (
        <>
          <h2 className="aw-text text-4xl font-black">Zero Endless Spirals!</h2>
          <p className="aw-text-secondary mt-3 max-w-md">
            Every single session stayed clean, short, and under control. Teach us your ways.
          </p>
        </>
      )}
    </SlideShell>
  );
}

/**
 * Slide 14: Prompt Hall of Fame
 */
export function Slide14PromptHallOfFame({ period, anonymize, mode, reducedMotion }: SlideProps) {
  const isLight = mode === 'light';
  const [hideText, setHideText] = useState(false);
  const { shortestLazy, longestSpec } = period.promptHallOfFame;

  return (
    <SlideShell
      eyebrow="Prompt Hall of Fame"
      palette={SLIDE_PALETTES.hall!}
      mode={mode}
      reducedMotion={reducedMotion}
    >
      <div className="flex items-center gap-3">
        <h2 className="aw-text text-3xl font-black tracking-tight sm:text-5xl">
          Two sides of your brain
        </h2>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setHideText((v) => !v);
          }}
          className="aw-pill aw-text inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold hover:opacity-85"
          title="Blur prompt quotes for screenshots"
        >
          {hideText ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          {hideText ? 'Reveal' : 'Blur'}
        </button>
      </div>
      <p className="aw-text-muted mt-2 text-xs">Secrets, API keys, XML wrappers &amp; local paths are scrubbed automatically.</p>

      <div className="mt-7 grid w-full max-w-3xl grid-cols-1 gap-4 text-left sm:grid-cols-2">
        <div className="aw-card flex flex-col justify-between rounded-2xl p-5">
          <div>
            <div className={`flex items-center gap-2 text-xs font-bold tracking-wider uppercase ${isLight ? 'text-amber-700' : 'text-amber-300'}`}>
              <MessageSquareQuote className="h-4 w-4" />
              Shortest &quot;Just Figure It Out&quot; Prompt
            </div>
            <blockquote
              className={`aw-inset aw-text mt-4 rounded-xl p-4 font-mono-tabular text-2xl font-bold transition ${
                hideText ? 'blur-md select-none' : ''
              }`}
            >
              &ldquo;{shortestLazy?.text ?? 'fix'}&rdquo;
            </blockquote>
          </div>
          {shortestLazy && (
            <div className="aw-text-muted mt-4 flex items-center justify-between text-xs">
              <span>
                {shortestLazy.wordCount} word{shortestLazy.wordCount === 1 ? '' : 's'} ·{' '}
                {anonymize ? shortestLazy.projectCodename : shortestLazy.projectName}
              </span>
              <span>{getSourceLabel(shortestLazy.source)}</span>
            </div>
          )}
        </div>

        <div className="aw-card flex flex-col justify-between rounded-2xl p-5">
          <div>
            <div className={`flex items-center gap-2 text-xs font-bold tracking-wider uppercase ${isLight ? 'text-sky-700' : 'text-sky-300'}`}>
              <MessageSquareQuote className="h-4 w-4" />
              Longest Mega-Spec Prompt
            </div>
            <blockquote
              className={`aw-inset aw-text-secondary mt-4 max-h-44 overflow-y-auto rounded-xl p-4 text-sm leading-relaxed transition ${
                hideText ? 'blur-md select-none' : ''
              }`}
            >
              &ldquo;{longestSpec?.text ?? 'No long spec recorded yet.'}&rdquo;
            </blockquote>
          </div>
          {longestSpec && (
            <div className="aw-text-muted mt-4 flex items-center justify-between text-xs">
              <span>
                {longestSpec.wordCount.toLocaleString()} words ·{' '}
                {anonymize ? longestSpec.projectCodename : longestSpec.projectName}
              </span>
              <span>{getSourceLabel(longestSpec.source)}</span>
            </div>
          )}
        </div>
      </div>
    </SlideShell>
  );
}

/**
 * Slide 15: Developer Archetype & Roast (with ConfettiBurst!)
 */
export function Slide15ArchetypeRoast({ period, mode, reducedMotion }: SlideProps) {
  const isLight = mode === 'light';
  const { archetype } = period;

  return (
    <SlideShell
      eyebrow="Your AI Developer Archetype"
      palette={SLIDE_PALETTES.archetype!}
      mode={mode}
      reducedMotion={reducedMotion}
    >
      <ConfettiBurst disabled={reducedMotion} />

      <div
        className={`mb-2 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold ${
          isLight
            ? 'border-emerald-600/30 bg-emerald-600/10 text-emerald-800'
            : 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200'
        }`}
      >
        <Bot className="h-3.5 w-3.5" />
        {archetype.enhancedByAi
          ? `AI-Enhanced Persona (${archetype.providerLabel})`
          : 'Local Deterministic Persona Engine'}
      </div>

      <h2
        className={`max-w-3xl bg-clip-text text-4xl font-black tracking-tight text-transparent sm:text-6xl ${
          isLight
            ? 'bg-gradient-to-r from-emerald-700 via-slate-900 to-fuchsia-700'
            : 'bg-gradient-to-r from-emerald-300 via-white to-fuchsia-300'
        }`}
      >
        {archetype.title}
      </h2>
      <p className="aw-text-secondary mt-3 max-w-2xl text-lg">{archetype.tagline}</p>

      <div className="mt-6 grid w-full max-w-3xl grid-cols-1 gap-3 text-left sm:grid-cols-2">
        <div
          className={`rounded-2xl border p-4 backdrop-blur-md ${
            isLight
              ? 'border-emerald-600/25 bg-emerald-600/10'
              : 'border-emerald-400/25 bg-emerald-500/8'
          }`}
        >
          <div className={`text-[11px] font-bold tracking-wider uppercase ${isLight ? 'text-emerald-800' : 'text-emerald-300'}`}>
            Superpower
          </div>
          <p className="aw-text mt-1 text-sm">{archetype.superpower}</p>
        </div>
        <div
          className={`rounded-2xl border p-4 backdrop-blur-md ${
            isLight
              ? 'border-rose-600/25 bg-rose-600/10'
              : 'border-rose-400/25 bg-rose-500/8'
          }`}
        >
          <div className={`text-[11px] font-bold tracking-wider uppercase ${isLight ? 'text-rose-800' : 'text-rose-300'}`}>
            Toxic Trait
          </div>
          <p className="aw-text mt-1 text-sm">{archetype.toxicTrait}</p>
        </div>
      </div>

      <div className="aw-card mt-4 w-full max-w-3xl rounded-2xl p-5 text-left">
        <div className={`text-[11px] font-bold tracking-wider uppercase ${isLight ? 'text-amber-700' : 'text-amber-300'}`}>
          Gentle Roast
        </div>
        <ul className="aw-text-secondary mt-2.5 flex flex-col gap-2 text-sm">
          {archetype.roastLines.map((line, i) => (
            <li key={i} className="flex gap-2">
              <span className={isLight ? 'text-amber-600' : 'text-amber-300'}>→</span>
              <span>{line}</span>
            </li>
          ))}
        </ul>
        <div className="aw-text-muted mt-4 border-t border-[var(--border-subtle)] pt-3 text-xs">
          <strong className="aw-text">Next Year&apos;s Prediction:</strong> {archetype.prediction}
        </div>
      </div>
    </SlideShell>
  );
}
