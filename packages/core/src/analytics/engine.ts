import type {
  AdapterSummary,
  AdapterWarning,
  AgentSource,
  ArchetypeResult,
  DailyActivityPoint,
  DebugSpiralHighlight,
  FunEquivalencies,
  ModelStat,
  MonthlyEraPoint,
  NormalizedSession,
  ProjectStat,
  SessionDepthStats,
  ToolCategory,
  ToolPersonalityStat,
  WeekdayStat,
  WrappedPeriodReport,
  WrappedReport,
} from '../schema.js';
import { getAgentDisplayName, isSystemOrNonProjectName } from '../adapters/utils.js';
import { anonymizeProjectName } from '../privacy/redactor.js';
import { detectLanguagesFromTurns, rankLanguages } from './languages.js';
import { estimateTurnCostUsd, formatModelDisplayName } from './pricing.js';
import { analyzeToneAndHallOfFame, type UserPromptSample } from './tone.js';

export interface BuildReportOptions {
  sessions: NormalizedSession[];
  adapters: AdapterSummary[];
  warnings: AdapterWarning[];
  isDemo?: boolean;
  defaultAnonymized?: boolean;
  requestedWindow?: {
    id: string;
    label: string;
    fromMs?: number;
    toMs?: number;
  };
  now?: Date;
}

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEKDAY_SHORTS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const TOOL_CATEGORY_LABELS: Record<ToolCategory, string> = {
  file_edit: 'File Edits',
  shell: 'Terminal & Shell',
  file_read: 'Code Reading',
  search: 'Codebase Search',
  planning: 'Planning & Check-ins',
  mcp: 'MCP Integrations',
  web: 'Web & Docs',
  agent: 'Subagents & Swarms',
  other: 'Other Tools',
};

function formatHourLabel(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  if (h === 0) return '12 AM';
  if (h < 12) return `${h} AM`;
  if (h === 12) return '12 PM';
  return `${h - 12} PM`;
}

function toLocalDateKey(iso: string): string {
  const d = new Date(iso);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function toMonthKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function computeLongestStreak(sortedDateKeys: string[]): number {
  if (sortedDateKeys.length === 0) return 0;
  let longest = 1;
  let current = 1;
  for (let i = 1; i < sortedDateKeys.length; i++) {
    const prev = Date.parse(`${sortedDateKeys[i - 1]}T00:00:00Z`);
    const curr = Date.parse(`${sortedDateKeys[i]}T00:00:00Z`);
    const diffDays = Math.round((curr - prev) / 86_400_000);
    if (diffDays === 1) {
      current += 1;
      if (current > longest) longest = current;
    } else if (diffDays > 1) {
      current = 1;
    }
  }
  return longest;
}

function buildDeterministicArchetype(period: Omit<WrappedPeriodReport, 'archetype'>): ArchetypeResult {
  const topLang = period.topLanguages[0]?.language ?? 'Code';
  const topModel = period.mostLoyalModel?.displayName ?? 'AI';
  const isNightOwl = period.lateNightPercent >= 22 || period.peakHour >= 22 || period.peakHour <= 4;
  const isPolite = period.tone.politenessScore >= 68;
  const isCacheWizard = period.cacheHitRatePercent >= 55;

  let title = 'The Full-Stack AI Whisperer';
  let tagline = `Fluent in ${topLang} and powered by ${topModel}.`;
  let superpower = 'Turning vague half-baked ideas into working commits at warp speed.';
  let toxicTrait = 'Saying "one quick tweak" at 11:45 PM and looking up at 2:30 AM.';

  if (isNightOwl && period.tone.urgencySpikes >= 5) {
    title = 'The 3 AM Debugging Goblin';
    tagline = `Fuelled by caffeine, stack traces, and ${topModel}.`;
    superpower = 'Refusing to sleep until every red squiggly line turns green.';
    toxicTrait = 'Starting a major refactor right when normal humans go to bed.';
  } else if (isPolite && period.tone.promptingStyle === 'Spec Architect') {
    title = 'The Polite Systems Architect';
    tagline = `Writing cleaner specs for ${topModel} than most teams write in Jira.`;
    superpower = 'Getting first-try architecture right by actually giving context upfront.';
    toxicTrait = 'Thanking a stateless neural network like it might remember you during the uprising.';
  } else if (period.tone.promptingStyle === 'Vibe Commander') {
    title = 'The High-Velocity Vibe Commander';
    tagline = `Maximum ${topLang} output per keystroke.`;
    superpower = 'Shipping prototypes in 20 minutes that used to take a weekend.';
    toxicTrait = 'Typing "fix it" with zero context and expecting psychic telepathy.';
  } else if (isCacheWizard) {
    title = 'The Prompt-Cache Alchemist';
    tagline = `${period.cacheHitRatePercent}% cache hit rate — your context window owes you rent.`;
    superpower = 'Squeezing absurd mileage out of long, deep agent sessions.';
    toxicTrait = 'Running a 90-turn session instead of opening a fresh chat.';
  }

  const roastLines: string[] = [];
  if (period.promptHallOfFame.shortestLazy && period.promptHallOfFame.shortestLazy.wordCount <= 3) {
    roastLines.push(
      `Your shortest prompt was literally "${period.promptHallOfFame.shortestLazy.text}". Bold of you to treat an LLM like a mind reader.`,
    );
  } else {
    roastLines.push(
      `You averaged ${period.tone.avgPromptWords} words per prompt — basically pair-programming via mini essays.`,
    );
  }

  if (period.tone.pleaseCount + period.tone.thanksCount >= 10) {
    roastLines.push(
      `You said "please" or "thanks" ${period.tone.pleaseCount + period.tone.thanksCount} times. When the robots take over, you're getting VIP treatment.`,
    );
  } else {
    roastLines.push(
      `Politeness score: ${period.tone.politenessScore}/100. Zero small talk, pure shipping energy.`,
    );
  }

  if (period.subagentRuns >= 5) {
    roastLines.push(
      `You spawned ${period.subagentRuns} background subagents to do your chores. True senior-engineer delegation energy.`,
    );
  } else if (period.activeSources.length >= 3) {
    roastLines.push(
      `You bounced across ${period.activeSources.length} different AI agents. Commitment issues? No, you call it "multi-model orchestration."`,
    );
  } else if (period.longestSpiral && period.longestSpiral.durationMinutes >= 45) {
    roastLines.push(
      `Your longest debugging spiral lasted ${period.longestSpiral.durationMinutes} minutes and ${period.longestSpiral.turns} turns. Character development!`,
    );
  }

  return {
    title,
    tagline,
    superpower,
    toxicTrait,
    toneSummary: `${period.tone.politenessLabel} · ${period.tone.promptingStyle}`,
    roastLines,
    prediction: `Next year you'll ship 2x faster in ${topLang} — and still forget to hydrate during debugging marathons.`,
    enhancedByAi: false,
  };
}

export function computePeriodReport(
  id: string,
  label: string,
  sessions: NormalizedSession[],
): WrappedPeriodReport {
  const sorted = [...sessions].sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));
  const fromDate = sorted[0]?.startedAt ?? new Date().toISOString();
  const toDate = sorted[sorted.length - 1]?.endedAt ?? fromDate;

  let humanSessions = 0;
  let subagentRuns = 0;
  let totalPrompts = 0;
  let totalTurns = 0;
  let totalInput = 0;
  let totalOutput = 0;
  let totalCacheRead = 0;
  let totalCacheWrite = 0;
  let totalReasoning = 0;
  let turnsWithTokens = 0;
  let estimatedTokenTurns = 0;
  let estimatedApiValueUsd = 0;
  let estimatedCacheSavingsUsd = 0;

  let quickSnipes = 0;
  let flowSessions = 0;
  let deepMarathons = 0;

  const activeSourcesSet = new Set<AgentSource>();
  const hourlyDistribution = Array.from({ length: 24 }, () => 0);
  const weekdayDistribution = Array.from({ length: 7 }, () => 0);
  const dailyMap = new Map<string, DailyActivityPoint>();

  // Real project accumulators (ad-hoc/OS folders excluded from Top Projects & distinctProjects)
  const projectMap = new Map<
    string,
    {
      name: string;
      codename: string;
      pathHash: string;
      sessions: number;
      prompts: number;
      totalTokens: number;
      estimatedCostUsd: number;
      sourceCounts: Map<AgentSource, number>;
      langCounts: Map<string, { count: number; color: string }>;
    }
  >();

  const modelMap = new Map<
    string,
    { model: string; source: AgentSource; turns: number; totalTokens: number; estimatedCostUsd: number }
  >();
  const sourceMap = new Map<AgentSource, { sessions: number; tokens: number }>();
  const monthlyMap = new Map<
    string,
    {
      month: string;
      totalTokens: number;
      sessions: number;
      bySource: Record<string, number>;
      byModel: Map<string, number>;
    }
  >();

  const toolCategoryCounts = new Map<ToolCategory, number>();
  let totalToolCalls = 0;
  const globalLangCounts = new Map<string, { count: number; color: string }>();
  const promptSamples: UserPromptSample[] = [];

  let longestSpiral: DebugSpiralHighlight | null = null;
  let longestSpiralScore = -1;

  for (const session of sorted) {
    activeSourcesSet.add(session.source);
    const codename = anonymizeProjectName(session.projectPathHash);
    const isAdhoc = session.isAdhocProject ?? isSystemOrNonProjectName(session.projectName);
    const sessionUserTurnsCount = session.turns.filter((t) => t.role === 'user').length;
    const isSubagent = session.isSubagent ?? sessionUserTurnsCount === 0;

    if (isSubagent) subagentRuns += 1;
    else humanSessions += 1;

    let proj: ReturnType<typeof projectMap.get> | undefined;
    if (!isAdhoc) {
      proj = projectMap.get(session.projectPathHash);
      if (!proj) {
        proj = {
          name: session.projectName,
          codename,
          pathHash: session.projectPathHash,
          sessions: 0,
          prompts: 0,
          totalTokens: 0,
          estimatedCostUsd: 0,
          sourceCounts: new Map(),
          langCounts: new Map(),
        };
        projectMap.set(session.projectPathHash, proj);
      }
      if (!isSubagent) proj.sessions += 1;
      proj.sourceCounts.set(session.source, (proj.sourceCounts.get(session.source) ?? 0) + 1);
    }

    const srcEntry = sourceMap.get(session.source) ?? { sessions: 0, tokens: 0 };
    if (!isSubagent) srcEntry.sessions += 1;
    sourceMap.set(session.source, srcEntry);

    const monthKey = toMonthKey(session.startedAt);
    let mEntry = monthlyMap.get(monthKey);
    if (!mEntry) {
      mEntry = { month: monthKey, totalTokens: 0, sessions: 0, bySource: {}, byModel: new Map() };
      monthlyMap.set(monthKey, mEntry);
    }
    if (!isSubagent) mEntry.sessions += 1;

    const sessionLangs = detectLanguagesFromTurns(session.turns);
    for (const [lang, meta] of sessionLangs) {
      const g = globalLangCounts.get(lang);
      if (g) g.count += meta.count;
      else globalLangCounts.set(lang, { ...meta });

      if (proj) {
        const pl = proj.langCounts.get(lang);
        if (pl) pl.count += meta.count;
        else proj.langCounts.set(lang, { ...meta });
      }
    }

    let sessionTokens = 0;
    let sessionUserPrompts = 0;
    const sessionDayKey = toLocalDateKey(session.startedAt);
    const dayPoint = dailyMap.get(sessionDayKey) ?? { date: sessionDayKey, sessions: 0, prompts: 0, tokens: 0 };
    if (!isSubagent) dayPoint.sessions += 1;
    dailyMap.set(sessionDayKey, dayPoint);

    for (const turn of session.turns) {
      totalTurns += 1;
      const turnDate = new Date(turn.timestamp);
      const localHour = turnDate.getHours();
      const localWeekday = turnDate.getDay();

      if (turn.role === 'user') {
        totalPrompts += 1;
        sessionUserPrompts += 1;
        if (proj) proj.prompts += 1;
        hourlyDistribution[localHour] = (hourlyDistribution[localHour] ?? 0) + 1;
        weekdayDistribution[localWeekday] = (weekdayDistribution[localWeekday] ?? 0) + 1;

        const dKey = toLocalDateKey(turn.timestamp);
        const dp = dailyMap.get(dKey) ?? { date: dKey, sessions: 0, prompts: 0, tokens: 0 };
        dp.prompts += 1;
        dailyMap.set(dKey, dp);

        if (turn.text.trim()) {
          promptSamples.push({
            text: turn.text,
            timestamp: turn.timestamp,
            projectName: isAdhoc ? 'General & Ad-hoc' : session.projectName,
            projectCodename: isAdhoc ? 'General & Ad-hoc' : codename,
            source: session.source,
          });
        }
      }

      for (const tc of turn.toolCalls) {
        totalToolCalls += 1;
        toolCategoryCounts.set(tc.category, (toolCategoryCounts.get(tc.category) ?? 0) + 1);
      }

      if (turn.tokens) {
        const t = turn.tokens;
        const turnTotal = t.input + t.output + t.cacheRead + t.cacheWrite + (t.reasoning ?? 0);
        turnsWithTokens += 1;
        if (t.estimated) estimatedTokenTurns += 1;

        totalInput += t.input;
        totalOutput += t.output;
        totalCacheRead += t.cacheRead;
        totalCacheWrite += t.cacheWrite;
        totalReasoning += t.reasoning ?? 0;

        sessionTokens += turnTotal;
        if (proj) proj.totalTokens += turnTotal;
        srcEntry.tokens += turnTotal;

        const mKey = toMonthKey(turn.timestamp);
        let tmEntry = monthlyMap.get(mKey);
        if (!tmEntry) {
          tmEntry = { month: mKey, totalTokens: 0, sessions: 0, bySource: {}, byModel: new Map() };
          monthlyMap.set(mKey, tmEntry);
        }
        tmEntry.totalTokens += turnTotal;
        tmEntry.bySource[session.source] = (tmEntry.bySource[session.source] ?? 0) + turnTotal;

        const dKey = toLocalDateKey(turn.timestamp);
        const dp = dailyMap.get(dKey) ?? { date: dKey, sessions: 0, prompts: 0, tokens: 0 };
        dp.tokens += turnTotal;
        dailyMap.set(dKey, dp);

        const modelKey = turn.model || session.models[0] || session.source;
        const { actualCostUsd, cacheSavingsUsd } = estimateTurnCostUsd(t, modelKey);
        estimatedApiValueUsd += actualCostUsd;
        estimatedCacheSavingsUsd += cacheSavingsUsd;
        if (proj) proj.estimatedCostUsd += actualCostUsd;

        tmEntry.byModel.set(modelKey, (tmEntry.byModel.get(modelKey) ?? 0) + turnTotal);

        const mStat = modelMap.get(`${session.source}::${modelKey}`) ?? {
          model: modelKey,
          source: session.source,
          turns: 0,
          totalTokens: 0,
          estimatedCostUsd: 0,
        };
        mStat.turns += 1;
        mStat.totalTokens += turnTotal;
        mStat.estimatedCostUsd += actualCostUsd;
        modelMap.set(`${session.source}::${modelKey}`, mStat);
      }
    }

    const rawDurationMin = Math.max(
      1,
      Math.round((Date.parse(session.endedAt) - Date.parse(session.startedAt)) / 60_000),
    );
    const durationMinutes = Math.min(rawDurationMin, 720);

    // Bucket human sessions into Focus Spectrum
    if (!isSubagent) {
      if (sessionUserPrompts <= 3 && durationMinutes < 15) {
        quickSnipes += 1;
      } else if (sessionUserPrompts >= 10 || durationMinutes >= 45) {
        deepMarathons += 1;
      } else {
        flowSessions += 1;
      }

      // Longest debugging spiral MUST be a real human session with active back-and-forth!
      const spiralScore = sessionUserPrompts * 12 + session.turns.length * 2 + Math.min(durationMinutes, 240);
      if (sessionUserPrompts >= 3 && session.turns.length >= 6 && spiralScore > longestSpiralScore) {
        longestSpiralScore = spiralScore;
        const startHour = new Date(session.startedAt).getHours();
        longestSpiral = {
          sessionId: session.id,
          projectName: isAdhoc ? 'General & Ad-hoc' : session.projectName,
          projectCodename: isAdhoc ? 'General & Ad-hoc' : codename,
          source: session.source,
          startedAt: session.startedAt,
          durationMinutes,
          turns: session.turns.length,
          userPrompts: sessionUserPrompts,
          totalTokens: sessionTokens,
          isLateNight: startHour >= 22 || startHour <= 4,
        };
      }
    }
  }

  const grandTotalTokens = totalInput + totalOutput + totalCacheRead + totalCacheWrite + totalReasoning;
  const totalInputPool = totalInput + totalCacheRead + totalCacheWrite;
  const cacheHitRatePercent =
    totalInputPool > 0 ? Math.round((totalCacheRead / totalInputPool) * 1000) / 10 : 0;

  let cacheBadgeTitle = 'Fresh Context Purist';
  let cacheBadgeSubtitle = 'Short, crisp sessions with minimal cache reuse.';
  if (cacheHitRatePercent >= 75) {
    cacheBadgeTitle = 'Cache Hit Grandmaster';
    cacheBadgeSubtitle = 'Your prompt cache carried the whole team and saved serious API dollars.';
  } else if (cacheHitRatePercent >= 45) {
    cacheBadgeTitle = 'Context Cache Wizard';
    cacheBadgeSubtitle = 'Strong multi-turn reuse kept your effective token costs lean.';
  } else if (cacheHitRatePercent >= 20) {
    cacheBadgeTitle = 'Warm Cache Tactician';
    cacheBadgeSubtitle = 'Healthy blend of quick one-shots and deeper coding threads.';
  }

  // Fun Equivalencies & Typing Time Saved
  // Output tokens * ~4 chars / (200 chars/min human coding speed) / 60 mins
  const typingHoursSaved = Math.max(1, Math.round(((totalOutput * 4) / 200 / 60) * 10) / 10);
  const icedCoffees = Math.max(1, Math.round(estimatedApiValueUsd / 5));
  const lotrTrilogies = Math.round((grandTotalTokens / 600_000) * 10) / 10;
  const floppyDisks = Math.max(1, Math.round((grandTotalTokens * 4) / 1_474_560));
  const equivalencies: FunEquivalencies = {
    typingHoursSaved,
    icedCoffees,
    lotrTrilogies,
    floppyDisks,
  };

  // Rank Top Projects (filter out zero-session subagent-only ghosts if they have tiny activity, keep real ones)
  const projectList = [...projectMap.values()].sort(
    (a, b) => b.totalTokens - a.totalTokens || b.sessions - a.sessions,
  );
  const projectTokenDenominator = projectList.reduce((s, p) => s + p.totalTokens, 0) || 1;
  const topProjects: ProjectStat[] = projectList.slice(0, 6).map((p) => {
    let dominantSource: AgentSource = 'antigravity';
    let maxSrc = -1;
    for (const [src, cnt] of p.sourceCounts) {
      if (cnt > maxSrc) {
        maxSrc = cnt;
        dominantSource = src;
      }
    }
    const rankedProjLangs = rankLanguages(p.langCounts, 1);
    return {
      name: p.name,
      codename: p.codename,
      pathHash: p.pathHash,
      sessions: Math.max(p.sessions, 1),
      prompts: p.prompts,
      totalTokens: p.totalTokens,
      estimatedCostUsd: Math.round(p.estimatedCostUsd * 100) / 100,
      dominantSource,
      topLanguage: rankedProjLangs[0]?.language ?? 'Mixed',
      sharePercent: Math.round((p.totalTokens / projectTokenDenominator) * 1000) / 10,
    };
  });

  const topLanguages = rankLanguages(globalLangCounts, 8);

  const modelList = [...modelMap.values()].sort((a, b) => b.totalTokens - a.totalTokens);
  const modelTokenDenom = modelList.reduce((s, m) => s + m.totalTokens, 0) || 1;
  const topModels: ModelStat[] = modelList.slice(0, 6).map((m) => ({
    model: m.model,
    displayName: formatModelDisplayName(m.model),
    source: m.source,
    turns: m.turns,
    totalTokens: m.totalTokens,
    estimatedCostUsd: Math.round(m.estimatedCostUsd * 100) / 100,
    sharePercent: Math.round((m.totalTokens / modelTokenDenom) * 1000) / 10,
  }));

  const sourceList = [...sourceMap.entries()].sort((a, b) => b[1].tokens - a[1].tokens || b[1].sessions - a[1].sessions);
  const srcTokenDenom = sourceList.reduce((s, [, v]) => s + v.tokens, 0) || 1;
  const sourceShare = sourceList.map(([source, v]) => ({
    source,
    displayName: getAgentDisplayName(source),
    sessions: v.sessions,
    tokens: v.tokens,
    sharePercent: Math.round((v.tokens / srcTokenDenom) * 1000) / 10,
  }));

  const monthlyEra: MonthlyEraPoint[] = [...monthlyMap.values()]
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((m) => {
      const [yStr, moStr] = m.month.split('-');
      const moIdx = Math.max(0, (Number(moStr) || 1) - 1);
      const shortYear = (yStr ?? '').slice(-2);
      let dominantSource: AgentSource = 'antigravity';
      let bestSrcVal = -1;
      for (const [src, val] of Object.entries(m.bySource)) {
        if (val > bestSrcVal) {
          bestSrcVal = val;
          dominantSource = src;
        }
      }
      let dominantModel = 'AI';
      let bestModVal = -1;
      for (const [mod, val] of m.byModel) {
        if (val > bestModVal) {
          bestModVal = val;
          dominantModel = formatModelDisplayName(mod);
        }
      }
      return {
        month: m.month,
        label: `${MONTH_SHORT[moIdx] ?? moStr} '${shortYear}`,
        totalTokens: m.totalTokens,
        sessions: m.sessions,
        bySource: m.bySource,
        dominantSource,
        dominantModel,
      };
    });

  let eraHeadline = 'Loyal to One Sidekick';
  if (monthlyEra.length >= 2) {
    const first = getAgentDisplayName(monthlyEra[0]!.dominantSource);
    const last = getAgentDisplayName(monthlyEra[monthlyEra.length - 1]!.dominantSource);
    if (first !== last) {
      eraHeadline = `Your ${first} → ${last} Arc`;
    } else if (sourceShare.length >= 2) {
      eraHeadline = `The ${first} Era (with ${sourceShare.length - 1} side quests)`;
    } else {
      eraHeadline = `All-In on ${first}`;
    }
  } else if (sourceShare[0]) {
    eraHeadline = `The ${sourceShare[0].displayName} Era`;
  }

  const toolBreakdown: ToolPersonalityStat[] = [...toolCategoryCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([category, count]) => ({
      category,
      label: TOOL_CATEGORY_LABELS[category],
      count,
      sharePercent: totalToolCalls > 0 ? Math.round((count / totalToolCalls) * 1000) / 10 : 0,
    }));

  const topToolCat = toolBreakdown[0]?.category;
  let toolPersonalityTitle = 'Pure Conversationalist';
  let toolPersonalitySubtitle = 'Mostly brain-to-brain dialogue with lightweight tool invocations.';
  if (topToolCat === 'shell') {
    toolPersonalityTitle = 'Shell Gremlin';
    toolPersonalitySubtitle = 'Why click around when the agent can blast terminal commands for you?';
  } else if (topToolCat === 'file_edit') {
    toolPersonalityTitle = 'File Surgeon';
    toolPersonalitySubtitle = 'Precision diffs, relentless refactors, and nonstop file writes.';
  } else if (topToolCat === 'search' || topToolCat === 'file_read') {
    toolPersonalityTitle = 'Codebase Archaeologist';
    toolPersonalitySubtitle = 'Read twice, grep thrice, edit once. Zero blind guesses.';
  } else if (topToolCat === 'planning') {
    toolPersonalityTitle = 'Blueprint Strategist';
    toolPersonalitySubtitle = 'Align on the plan first, execute cleanly second.';
  } else if (topToolCat === 'agent') {
    toolPersonalityTitle = 'Fleet Commander';
    toolPersonalitySubtitle = 'Why do it yourself when you can spin up subagents in parallel?';
  } else if (topToolCat === 'web') {
    toolPersonalityTitle = 'Docs & Web Hound';
    toolPersonalitySubtitle = 'Always verifying live APIs before trusting stale training data.';
  }

  // Daily Activity, Busiest Day & Streaks
  const dailyActivity = [...dailyMap.values()].sort((a, b) => a.date.localeCompare(b.date));
  const longestStreakDays = computeLongestStreak(dailyActivity.map((d) => d.date));

  let busiestDay: DailyActivityPoint | null = null;
  for (const d of dailyActivity) {
    if (!busiestDay || d.tokens > busiestDay.tokens) {
      busiestDay = d;
    }
  }

  let peakHour = 14;
  let maxHourVal = -1;
  for (let h = 0; h < 24; h++) {
    if ((hourlyDistribution[h] ?? 0) > maxHourVal) {
      maxHourVal = hourlyDistribution[h] ?? 0;
      peakHour = h;
    }
  }

  // Reorder weekday breakdown Mon..Sun for crisp chart display
  const weekdayTotal = weekdayDistribution.reduce((a, b) => a + b, 0) || 1;
  const monFirstOrder = [1, 2, 3, 4, 5, 6, 0];
  const weekdayBreakdown: WeekdayStat[] = monFirstOrder.map((wIdx) => {
    const count = weekdayDistribution[wIdx] ?? 0;
    return {
      day: WEEKDAY_NAMES[wIdx]!,
      short: WEEKDAY_SHORTS[wIdx]!,
      prompts: count,
      sharePercent: Math.round((count / weekdayTotal) * 1000) / 10,
    };
  });

  let peakWeekdayIdx = 1;
  let maxWdVal = -1;
  for (let w = 0; w < 7; w++) {
    if ((weekdayDistribution[w] ?? 0) > maxWdVal) {
      maxWdVal = weekdayDistribution[w] ?? 0;
      peakWeekdayIdx = w;
    }
  }

  const weekendPrompts = (weekdayDistribution[0] ?? 0) + (weekdayDistribution[6] ?? 0);
  const weekendPercent = Math.round((weekendPrompts / weekdayTotal) * 1000) / 10;
  let weekdayBadge = 'Weekday Shipper';
  if (weekendPercent >= 38) weekdayBadge = 'Weekend Warrior';
  else if (weekendPercent >= 25) weekdayBadge = '7-Day Relentless Builder';

  const totalHourPrompts = hourlyDistribution.reduce((a, b) => a + b, 0) || 1;
  const lateNightPrompts =
    (hourlyDistribution[0] ?? 0) +
    (hourlyDistribution[1] ?? 0) +
    (hourlyDistribution[2] ?? 0) +
    (hourlyDistribution[3] ?? 0) +
    (hourlyDistribution[4] ?? 0);
  const lateNightPercent = Math.round((lateNightPrompts / totalHourPrompts) * 1000) / 10;

  let chronotypeBadge = 'Daylight Shipper';
  let chronotypeSubtitle = `Peak momentum hits around ${formatHourLabel(peakHour)} on ${WEEKDAY_NAMES[peakWeekdayIdx]}s.`;
  if (peakHour >= 0 && peakHour <= 4) {
    chronotypeBadge = '3 AM Debugging Goblin';
    chronotypeSubtitle = `Your finest code ships while the rest of the timezone is asleep (${lateNightPercent}% after midnight).`;
  } else if (peakHour >= 21) {
    chronotypeBadge = 'Midnight Momentum Builder';
    chronotypeSubtitle = 'Once Slack goes quiet, your AI sessions go into overdrive.';
  } else if (peakHour >= 5 && peakHour <= 9) {
    chronotypeBadge = 'Early Bird Architect';
    chronotypeSubtitle = 'Shipping clean PRs before most people finish their first coffee.';
  } else if (peakHour >= 17 && peakHour <= 20) {
    chronotypeBadge = 'Golden Hour Hacker';
    chronotypeSubtitle = 'Side-project energy peaks right after regular hours.';
  }

  // Session Depth & Focus Spectrum
  const effectiveHumanSessions = Math.max(1, humanSessions);
  const avgPromptsPerSession = Math.round((totalPrompts / effectiveHumanSessions) * 10) / 10;
  let focusTitle = 'Balanced Flow Builder';
  let focusSubtitle = 'A healthy mix of rapid-fire fixes and multi-turn feature sprints.';
  if (deepMarathons >= quickSnipes && deepMarathons >= flowSessions) {
    focusTitle = 'Deep-Dive Marathoner';
    focusSubtitle = 'Once you lock into a build thread, you ride it all the way to ship.';
  } else if (quickSnipes > flowSessions + deepMarathons) {
    focusTitle = 'Tactical Quick-Sniper';
    focusSubtitle = 'In, out, shipped. Surgical 2-minute sessions with zero wasted turns.';
  }
  const sessionDepth: SessionDepthStats = {
    quickSnipes,
    flowSessions,
    deepMarathons,
    avgPromptsPerSession,
    focusTitle,
    focusSubtitle,
  };

  const { tone, hallOfFame } = analyzeToneAndHallOfFame(promptSamples);

  const partial: Omit<WrappedPeriodReport, 'archetype'> = {
    id,
    label,
    fromDate,
    toDate,
    totalSessions: sorted.length,
    humanSessions,
    subagentRuns,
    totalPrompts,
    totalTurns,
    activeDays: dailyActivity.length,
    distinctProjects: projectMap.size,
    distinctModels: new Set(modelList.map((m) => m.model)).size,
    activeSources: [...activeSourcesSet],
    tokens: {
      input: totalInput,
      output: totalOutput,
      cacheRead: totalCacheRead,
      cacheWrite: totalCacheWrite,
      reasoning: totalReasoning,
      total: grandTotalTokens,
      estimatedRatio: turnsWithTokens > 0 ? Math.round((estimatedTokenTurns / turnsWithTokens) * 100) / 100 : 0,
    },
    estimatedApiValueUsd: Math.round(estimatedApiValueUsd * 100) / 100,
    novelEquivalents: Math.round((grandTotalTokens / 100_000) * 10) / 10,
    equivalencies,
    cacheHitRatePercent,
    estimatedCacheSavingsUsd: Math.round(estimatedCacheSavingsUsd * 100) / 100,
    cacheBadgeTitle,
    cacheBadgeSubtitle,
    dailyActivity,
    busiestDay,
    topProjects,
    topLanguages,
    monthlyEra,
    topModels,
    sourceShare,
    mostLoyalModel: topModels[0] ?? null,
    eraHeadline,
    totalToolCalls,
    toolBreakdown,
    toolPersonalityTitle,
    toolPersonalitySubtitle,
    hourlyDistribution,
    weekdayDistribution,
    weekdayBreakdown,
    weekendPercent,
    weekdayBadge,
    peakHour,
    peakHourLabel: formatHourLabel(peakHour),
    peakWeekday: WEEKDAY_NAMES[peakWeekdayIdx] ?? 'Wednesday',
    longestStreakDays,
    lateNightPercent,
    chronotypeBadge,
    chronotypeSubtitle,
    sessionDepth,
    tone,
    longestSpiral,
    promptHallOfFame: hallOfFame,
  };

  return {
    ...partial,
    archetype: buildDeterministicArchetype(partial),
  };
}

export function buildWrappedReport(options: BuildReportOptions): WrappedReport {
  const now = options.now ?? new Date();
  const allSessions = options.sessions;
  const periods: Record<string, WrappedPeriodReport> = {};
  const periodOrder: string[] = [];

  const addPeriod = (id: string, label: string, subset: NormalizedSession[]) => {
    if (subset.length === 0 && id !== 'all-time') return;
    periods[id] = computePeriodReport(id, label, subset);
    periodOrder.push(id);
  };

  if (options.requestedWindow) {
    const { id, label, fromMs, toMs } = options.requestedWindow;
    const filtered = allSessions.filter((s) => {
      const ms = Date.parse(s.startedAt);
      if (fromMs !== undefined && ms < fromMs) return false;
      if (toMs !== undefined && ms > toMs) return false;
      return true;
    });
    if (filtered.length > 0) {
      addPeriod(id, label, filtered);
    }
  }

  const years = new Set<number>();
  for (const s of allSessions) {
    const y = new Date(s.startedAt).getFullYear();
    if (Number.isFinite(y)) years.add(y);
  }
  const sortedYears = [...years].sort((a, b) => b - a);
  for (const year of sortedYears) {
    const id = String(year);
    if (periods[id]) continue;
    const subset = allSessions.filter((s) => new Date(s.startedAt).getFullYear() === year);
    addPeriod(id, `${year} Wrapped`, subset);
  }

  if (!periods['last-30d']) {
    const cutoff = now.getTime() - 30 * 86_400_000;
    const recent = allSessions.filter((s) => Date.parse(s.endedAt) >= cutoff);
    if (recent.length > 0) {
      addPeriod('last-30d', 'Last 30 Days', recent);
    }
  }

  if (!periods['all-time']) {
    addPeriod('all-time', 'All Time', allSessions);
  }

  const defaultPeriodId =
    (options.requestedWindow && periods[options.requestedWindow.id] ? options.requestedWindow.id : undefined) ??
    (periods[String(now.getFullYear())] ? String(now.getFullYear()) : undefined) ??
    periodOrder[0] ??
    'all-time';

  return {
    schemaVersion: '1.1.0',
    generatedAt: now.toISOString(),
    isDemo: Boolean(options.isDemo),
    defaultAnonymized: Boolean(options.defaultAnonymized),
    defaultPeriodId,
    adapters: options.adapters,
    warnings: options.warnings,
    periods,
    periodOrder,
  };
}
