/* DEV DIARY
 * [25/12/2026 14:13] Moved archetypes, chronotypes, and badges out of engine.ts into a
 * weighted multi-signal scoring engine. The old if/else chain let cacheHitRate >= 55 swallow
 * almost every modern agent user into Prompt-Cache Alchemist before rarer traits could show up.
 */

import type {
  ArchetypeResult,
  ToolCategory,
  ToolPersonalityStat,
  WrappedPeriodReport,
} from '../schema.js';

export type ArchetypePeriodInput = Omit<WrappedPeriodReport, 'archetype'>;

export interface TitleCatalogEntry {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
}

export interface ChronotypeInput {
  hourlyDistribution: number[];
  peakHour: number;
  peakHourLabel: string;
  peakWeekday: string;
  lateNightPercent: number;
}

export interface ChronotypeResult {
  id: string;
  badge: string;
  subtitle: string;
}

export interface BadgeResult {
  title: string;
  subtitle: string;
}

export interface FocusProfileInput {
  quickSnipes: number;
  flowSessions: number;
  deepMarathons: number;
  humanSessions: number;
  subagentRuns: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function getToolShare(breakdown: ToolPersonalityStat[], category: ToolCategory): number {
  return breakdown.find((t) => t.category === category)?.sharePercent ?? 0;
}

function getToolCount(breakdown: ToolPersonalityStat[], category: ToolCategory): number {
  return breakdown.find((t) => t.category === category)?.count ?? 0;
}

// ============================================================================
// 1. CHRONOTYPE CLASSIFIER (3 Pattern-Based + 9 Time-Window = 12 Chronotypes)
// ============================================================================

export const CHRONOTYPE_CATALOG: readonly TitleCatalogEntry[] = [
  { id: 'sleepless-daemon', title: 'Sleepless Daemon', summary: 'Activity spread across nearly every hour of the clock' },
  { id: 'split-shift-cyborg', title: 'Split-Shift Cyborg', summary: 'Bimodal morning and late-night bursts with an afternoon dip' },
  { id: 'vampire-shift-regular', title: 'Vampire Shift Regular', summary: 'Heavy post-midnight prompt share even without a 3 AM spike' },
  { id: 'witching-hour-gremlin', title: 'Witching-Hour Gremlin', summary: 'Peak output hits between 1 AM and 3 AM' },
  { id: 'pre-dawn-forgemaster', title: 'Pre-Dawn Forgemaster', summary: 'Shipping code in the quiet 4 AM–5 AM window before sunrise' },
  { id: 'sunrise-first-committer', title: 'Sunrise First-Committer', summary: 'Early-morning momentum between 6 AM and 8 AM' },
  { id: 'morning-standup-sprinter', title: 'Morning Standup Sprinter', summary: 'Peak velocity from 9 AM through 11 AM' },
  { id: 'high-noon-shipper', title: 'High-Noon Shipper', summary: 'Peak building right through lunch at 12 PM–1 PM' },
  { id: 'afternoon-flow-architect', title: 'Afternoon Flow Architect', summary: 'Locked-in deep work between 2 PM and 4 PM' },
  { id: 'golden-hour-hacker', title: 'Golden Hour Hacker', summary: 'Peak building right at dusk between 5 PM and 7 PM' },
  { id: 'after-hours-side-quester', title: 'After-Hours Side-Quester', summary: 'Post-work passion sprints from 8 PM to 9 PM' },
  { id: 'midnight-pulse-coder', title: 'Midnight Pulse Coder', summary: 'Late-evening overdrive from 10 PM through midnight' },
];

export function classifyChronotype(input: ChronotypeInput): ChronotypeResult {
  const { hourlyDistribution, peakHour, peakHourLabel, peakWeekday, lateNightPercent } = input;
  const total = hourlyDistribution.reduce((sum, count) => sum + count, 0);

  if (total >= 20) {
    const activeHours = hourlyDistribution.filter((c) => c > 0).length;
    const maxHourShare = (Math.max(...hourlyDistribution, 0) / total) * 100;

    const sumHours = (hours: number[]) =>
      hours.reduce((acc, h) => acc + (hourlyDistribution[h] ?? 0), 0);

    const earlyNightPct = (sumHours([0, 1, 2, 3, 4, 5]) / total) * 100;
    const morningBlockPct = (sumHours([7, 8, 9, 10, 11, 12, 13]) / total) * 100;
    const afternoonDipPct = (sumHours([14, 15, 16, 17, 18]) / total) * 100;
    const nightBlockPct = (sumHours([21, 22, 23, 0, 1, 2, 3]) / total) * 100;

    // Pattern 1: Round-the-clock flat distribution
    if (activeHours >= 18 && maxHourShare <= 11 && earlyNightPct >= 15) {
      return {
        id: 'sleepless-daemon',
        badge: 'Sleepless Daemon',
        subtitle: `Active across ${activeHours}/24 hours of the day — your IDE barely knows what sleep mode is.`,
      };
    }

    // Pattern 2: Bimodal morning + late-night coder with afternoon trough
    if (morningBlockPct >= 28 && nightBlockPct >= 28 && afternoonDipPct <= 16) {
      return {
        id: 'split-shift-cyborg',
        badge: 'Split-Shift Cyborg',
        subtitle: `Two distinct power spikes — morning shipping plus late-night builds (${Math.round(nightBlockPct)}% after 9 PM).`,
      };
    }

    // Pattern 3: Heavy after-midnight share even if the single tallest bar isn't 1–3 AM
    if (lateNightPercent >= 35 && (peakHour < 1 || peakHour > 3)) {
      return {
        id: 'vampire-shift-regular',
        badge: 'Vampire Shift Regular',
        subtitle: `${lateNightPercent}% of your prompts land after midnight, peaking near ${peakHourLabel}.`,
      };
    }
  }

  // Time-window peaks covering all 24 hours cleanly (0..23)
  if (peakHour >= 1 && peakHour <= 3) {
    return {
      id: 'witching-hour-gremlin',
      badge: 'Witching-Hour Gremlin',
      subtitle: `Peak momentum hits at ${peakHourLabel} while the rest of your timezone is asleep (${lateNightPercent}% after midnight).`,
    };
  }
  if (peakHour >= 4 && peakHour <= 5) {
    return {
      id: 'pre-dawn-forgemaster',
      badge: 'Pre-Dawn Forgemaster',
      subtitle: `Shipping commits at ${peakHourLabel} before the sun or CI queue even wakes up.`,
    };
  }
  if (peakHour >= 6 && peakHour <= 8) {
    return {
      id: 'sunrise-first-committer',
      badge: 'Sunrise First-Committer',
      subtitle: `Clean PRs flying by ${peakHourLabel} before most people finish their first coffee.`,
    };
  }
  if (peakHour >= 9 && peakHour <= 11) {
    return {
      id: 'morning-standup-sprinter',
      badge: 'Morning Standup Sprinter',
      subtitle: `Sharpest coding velocity hits around ${peakHourLabel} on ${peakWeekday}s.`,
    };
  }
  if (peakHour >= 12 && peakHour <= 13) {
    return {
      id: 'high-noon-shipper',
      badge: 'High-Noon Shipper',
      subtitle: `Peak momentum strikes at ${peakHourLabel} — who needs a lunch break when tests are green?`,
    };
  }
  if (peakHour >= 14 && peakHour <= 16) {
    return {
      id: 'afternoon-flow-architect',
      badge: 'Afternoon Flow Architect',
      subtitle: `Deep-focus shipping peaks at ${peakHourLabel}, with ${peakWeekday}s carrying the heaviest commits.`,
    };
  }
  if (peakHour >= 17 && peakHour <= 19) {
    return {
      id: 'golden-hour-hacker',
      badge: 'Golden Hour Hacker',
      subtitle: `Side-project energy surges right at dusk around ${peakHourLabel}.`,
    };
  }
  if (peakHour >= 20 && peakHour <= 21) {
    return {
      id: 'after-hours-side-quester',
      badge: 'After-Hours Side-Quester',
      subtitle: `Once daytime meetings wrap, your real builds take off around ${peakHourLabel}.`,
    };
  }

  // Hours 22, 23, and 0 (12 AM)
  return {
    id: 'midnight-pulse-coder',
    badge: 'Midnight Pulse Coder',
    subtitle: `Once Slack goes quiet, your AI sessions hit overdrive around ${peakHourLabel}.`,
  };
}

// ============================================================================
// 2. SECONDARY BADGE CLASSIFIERS (Cache, Tool Personality, Weekday, Focus)
// ============================================================================

export function classifyCacheBadge(cacheHitRatePercent: number): BadgeResult {
  if (cacheHitRatePercent >= 85) {
    return {
      title: 'Prompt-Cache Legend',
      subtitle: 'Absurd context reuse — you kept your prompt cache piping hot and slashed API spend.',
    };
  }
  if (cacheHitRatePercent >= 70) {
    return {
      title: 'Cache Hit Grandmaster',
      subtitle: 'Your prompt cache carried the whole team and saved serious API dollars.',
    };
  }
  if (cacheHitRatePercent >= 45) {
    return {
      title: 'Context Cache Wizard',
      subtitle: 'Strong multi-turn reuse kept your effective token costs lean.',
    };
  }
  if (cacheHitRatePercent >= 20) {
    return {
      title: 'Warm Cache Tactician',
      subtitle: 'Healthy blend of quick one-shots and deeper coding threads.',
    };
  }
  return {
    title: 'Fresh Context Purist',
    subtitle: 'Short, crisp sessions with minimal cache reuse.',
  };
}

export function classifyToolPersonality(toolBreakdown: ToolPersonalityStat[]): BadgeResult {
  const topCat = toolBreakdown[0]?.category;
  if (topCat === 'shell') {
    return {
      title: 'Shell Gremlin',
      subtitle: 'Why click around when the agent can blast terminal commands for you?',
    };
  }
  if (topCat === 'file_edit') {
    return {
      title: 'File Surgeon',
      subtitle: 'Precision diffs, relentless refactors, and nonstop file writes.',
    };
  }
  if (topCat === 'search') {
    return {
      title: 'Codebase Archaeologist',
      subtitle: 'Grep twice, map every reference, edit once. Zero blind guesses.',
    };
  }
  if (topCat === 'file_read') {
    return {
      title: 'Context Librarian',
      subtitle: 'Reading half the repository carefully before changing a single line.',
    };
  }
  if (topCat === 'planning') {
    return {
      title: 'Blueprint Strategist',
      subtitle: 'Align on the plan first, execute cleanly second.',
    };
  }
  if (topCat === 'mcp') {
    return {
      title: 'MCP Integrator',
      subtitle: 'Wiring external tools, APIs, and custom MCP servers straight into your agent.',
    };
  }
  if (topCat === 'agent') {
    return {
      title: 'Fleet Commander',
      subtitle: 'Why do it yourself when you can spin up subagents in parallel?',
    };
  }
  if (topCat === 'web') {
    return {
      title: 'Docs & Web Hound',
      subtitle: 'Always verifying live docs before trusting stale training data.',
    };
  }
  return {
    title: 'Pure Conversationalist',
    subtitle: 'Mostly brain-to-brain dialogue with lightweight tool invocations.',
  };
}

export function classifyWeekdayBadge(
  weekdayDistribution: number[],
  weekendPercent: number,
  weekdayTotal: number,
): string {
  const sundayPrompts = weekdayDistribution[0] ?? 0;
  const sundayPercent = weekdayTotal > 0 ? (sundayPrompts / weekdayTotal) * 100 : 0;

  if (sundayPercent >= 22 && weekendPercent >= 32 && weekdayTotal >= 15) {
    return 'Sunday-Night Shipper';
  }
  if (weekendPercent >= 38) {
    return 'Weekend Warrior';
  }
  if (weekendPercent >= 25) {
    return '7-Day Relentless Builder';
  }
  if (weekendPercent <= 5 && weekdayTotal >= 20) {
    return '9-to-5 Purist';
  }
  return 'Weekday Shipper';
}

export function classifyFocusProfile(input: FocusProfileInput): BadgeResult {
  const { quickSnipes, flowSessions, deepMarathons, humanSessions, subagentRuns } = input;
  if (subagentRuns >= 10 && subagentRuns >= humanSessions) {
    return {
      title: 'Swarm Delegator',
      subtitle: 'You spin up more autonomous background workers than manual chats.',
    };
  }
  if (deepMarathons >= quickSnipes && deepMarathons >= flowSessions) {
    return {
      title: 'Deep-Dive Marathoner',
      subtitle: 'Once you lock into a build thread, you ride it all the way to ship.',
    };
  }
  if (quickSnipes > flowSessions + deepMarathons) {
    return {
      title: 'Tactical Quick-Sniper',
      subtitle: 'In, out, shipped. Surgical 2-minute sessions with zero wasted turns.',
    };
  }
  return {
    title: 'Balanced Flow Builder',
    subtitle: 'A healthy mix of rapid-fire fixes and multi-turn feature sprints.',
  };
}

// ============================================================================
// 3. DEVELOPER ARCHETYPE WEIGHTED SCORING ENGINE (19 Specialists + 1 Fallback)
// ============================================================================

interface ArchetypeCandidate {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly priority: number; // Higher wins ties among equal scores
  score(p: ArchetypePeriodInput): number;
  build(p: ArchetypePeriodInput): {
    tagline: string;
    superpower: string;
    toxicTrait: string;
    prediction: string;
  };
}

const ARCHETYPE_CANDIDATES: readonly ArchetypeCandidate[] = [
  {
    id: '3am-debugging-goblin',
    title: 'The 3 AM Debugging Goblin',
    summary: 'Late-night coding mixed with urgent debugging spirals',
    priority: 19,
    score(p) {
      const isNightOwl = p.lateNightPercent >= 22 || (p.peakHour >= 0 && p.peakHour <= 4);
      const hasLateSpiral = Boolean(p.longestSpiral?.isLateNight && p.longestSpiral.durationMinutes >= 45);
      if (!isNightOwl || (p.tone.urgencySpikes < 5 && !hasLateSpiral)) return 0;
      const nightBoost = clamp(p.lateNightPercent * 0.7, 0, 26);
      const panicBoost = clamp(p.tone.urgencySpikes * 2.6, 0, 24);
      return clamp(46 + nightBoost + panicBoost + (hasLateSpiral ? 10 : 0), 0, 96);
    },
    build(p) {
      const topModel = p.mostLoyalModel?.displayName ?? 'AI';
      const topLang = p.topLanguages[0]?.language ?? 'code';
      return {
        tagline: `Fuelled by caffeine, stack traces, and ${topModel} at ${p.peakHourLabel}.`,
        superpower: 'Refusing to sleep until every red squiggly line turns green.',
        toxicTrait: 'Starting a major refactor right when normal humans go to bed.',
        prediction: `Next year you will conquer ${topLang} prod bugs twice as fast — still past midnight.`,
      };
    },
  },
  {
    id: 'swarm-overlord',
    title: 'The Swarm Overlord',
    summary: 'Delegating heavy work to autonomous subagents and parallel swarms',
    priority: 18,
    score(p) {
      const agentShare = getToolShare(p.toolBreakdown, 'agent');
      const subRatio = p.subagentRuns / Math.max(1, p.humanSessions);
      if (p.subagentRuns < 8 && agentShare < 15 && subRatio < 0.25) return 0;
      const runScore = clamp(p.subagentRuns * 1.4, 0, 30);
      const ratioScore = clamp(subRatio * 45, 0, 22);
      const toolScore = clamp(agentShare * 0.9, 0, 18);
      return clamp(42 + runScore + ratioScore + toolScore, 0, 95);
    },
    build(p) {
      const topLang = p.topLanguages[0]?.language ?? 'code';
      return {
        tagline: `Dispatched ${p.subagentRuns} subagents so you never have to write boilerplate twice.`,
        superpower: 'Orchestrating an entire engineering squad from a single prompt box.',
        toxicTrait: 'Spinning up three subagents to investigate a bug that took two lines to fix.',
        prediction: `Next year your subagent army ships ${topLang} PRs while you sip coffee.`,
      };
    },
  },
  {
    id: 'mcp-conductor',
    title: 'The MCP Conductor',
    summary: 'Heavy Model Context Protocol tooling and external agent integrations',
    priority: 17,
    score(p) {
      const mcpShare = getToolShare(p.toolBreakdown, 'mcp');
      const mcpCount = getToolCount(p.toolBreakdown, 'mcp');
      if (mcpShare < 18 || mcpCount < 12) return 0;
      return clamp(46 + (mcpShare - 18) * 1.35 + clamp(mcpCount * 0.25, 0, 16), 0, 94);
    },
    build(p) {
      const mcpCount = getToolCount(p.toolBreakdown, 'mcp');
      const topLang = p.topLanguages[0]?.language ?? 'systems';
      return {
        tagline: `${mcpCount.toLocaleString()} MCP tool calls — your agent has root access to your whole workflow.`,
        superpower: 'Turning isolated models into wired-in operators across docs, browsers, and APIs.',
        toxicTrait: 'Spending two hours wiring an MCP server to automate a five-minute task.',
        prediction: `Next year you'll connect ${topLang} repos, calendars, and coffee makers via MCP.`,
      };
    },
  },
  {
    id: 'multi-model-nomad',
    title: 'The Multi-Model Nomad',
    summary: 'Fluidly hopping across 3+ AI coding agents and 4+ models',
    priority: 16,
    score(p) {
      const topSourceShare = p.sourceShare[0]?.sharePercent ?? 100;
      if (p.activeSources.length < 3 || p.distinctModels < 4 || topSourceShare > 75) return 0;
      const spreadBonus = clamp((75 - topSourceShare) * 0.75, 0, 26);
      const sourceBonus = clamp((p.activeSources.length - 2) * 11, 0, 24);
      const modelBonus = clamp((p.distinctModels - 3) * 4, 0, 14);
      return clamp(44 + spreadBonus + sourceBonus + modelBonus, 0, 93);
    },
    build(p) {
      const topLang = p.topLanguages[0]?.language ?? 'code';
      return {
        tagline: `${p.activeSources.length} coding agents and ${p.distinctModels} models — zero vendor lock-in.`,
        superpower: 'Always routing the right problem to whichever model is hottest this week.',
        toxicTrait: 'Maintaining five separate agent dotfiles instead of finishing one side project.',
        prediction: `Next year you'll test three more agents before Q2 while shipping clean ${topLang}.`,
      };
    },
  },
  {
    id: 'slash-command-sorcerer',
    title: 'The Slash-Command Sorcerer',
    summary: 'Power-user addicted to /plan, /compact, /review, and custom slash workflows',
    priority: 15,
    score(p) {
      const totalSlash = p.tone.topSlashCommands.reduce((s, c) => s + c.count, 0);
      const slashRatio = totalSlash / Math.max(1, p.totalPrompts);
      if (totalSlash < 10 || slashRatio < 0.12) return 0;
      return clamp(46 + clamp(totalSlash * 0.8, 0, 22) + clamp(slashRatio * 95, 0, 24), 0, 92);
    },
    build(p) {
      const favCmd = p.tone.topSlashCommands[0]?.command ?? '/plan';
      const topLang = p.topLanguages[0]?.language ?? 'code';
      return {
        tagline: `Casting ${favCmd} like a spell — you treat chat inputs like a programmable CLI.`,
        superpower: 'Turning repeatable prompts into razor-sharp, zero-drift workflows.',
        toxicTrait: 'Typing /plan before asking a one-line question about CSS centering.',
        prediction: `Next year half your ${topLang} commits will be triggered by custom slash macros.`,
      };
    },
  },
  {
    id: 'apologetic-token-baron',
    title: 'The Apologetic Token Baron',
    summary: 'Massive token spend paired with disarming courtesy toward the machine',
    priority: 14,
    score(p) {
      const highVolume = p.tokens.total >= 50_000_000 || p.estimatedApiValueUsd >= 100;
      if (!highVolume || p.tone.politenessScore < 78) return 0;
      const volBonus = clamp(Math.log10(Math.max(1, p.tokens.total / 10_000_000)) * 18, 0, 24);
      const politeBonus = clamp((p.tone.politenessScore - 75) * 1.4, 0, 24);
      return clamp(46 + volBonus + politeBonus, 0, 92);
    },
    build(p) {
      const topModel = p.mostLoyalModel?.displayName ?? 'AI';
      return {
        tagline: `Politeness ${p.tone.politenessScore}/100 while burning industrial-grade ${topModel} tokens.`,
        superpower: 'Getting elite output out of massive sessions purely through impeccable manners.',
        toxicTrait: 'Apologizing to a GPU cluster for pasting a messy stack trace.',
        prediction: 'When AGI arrives, you will immediately receive priority inference and VIP seating.',
      };
    },
  },
  {
    id: 'polite-systems-architect',
    title: 'The Polite Systems Architect',
    summary: 'High politeness combined with detailed, PRD-level spec prompting',
    priority: 13,
    score(p) {
      if (p.tone.politenessScore < 68) return 0;
      const isSpec = p.tone.promptingStyle === 'Spec Architect' || p.tone.avgPromptWords >= 45;
      if (!isSpec) return 0;
      const wordBonus = clamp((p.tone.avgPromptWords - 40) * 0.65, 0, 24);
      const politeBonus = clamp((p.tone.politenessScore - 65) * 0.9, 0, 20);
      return clamp(48 + wordBonus + politeBonus, 0, 91);
    },
    build(p) {
      const topModel = p.mostLoyalModel?.displayName ?? 'AI';
      const topLang = p.topLanguages[0]?.language ?? 'systems';
      return {
        tagline: `Writing cleaner specs for ${topModel} than most teams write in Jira.`,
        superpower: 'Getting first-try architecture right by actually giving context upfront.',
        toxicTrait: 'Thanking a stateless neural network like it might remember you during the uprising.',
        prediction: `Next year your ${topLang} design docs will compile on the very first pass.`,
      };
    },
  },
  {
    id: 'weekend-launch-demon',
    title: 'The Weekend Launch Demon',
    summary: 'Shipping hardest on Saturday and Sunday while everyone else rests',
    priority: 12,
    score(p) {
      if (p.weekendPercent < 40 || p.totalPrompts < 15) return 0;
      return clamp(48 + (p.weekendPercent - 40) * 1.45, 0, 91);
    },
    build(p) {
      const topLang = p.topLanguages[0]?.language ?? 'code';
      return {
        tagline: `${p.weekendPercent}% of your prompts fired on weekends — Saturday is your real sprint day.`,
        superpower: 'Turning a quiet Sunday afternoon into a deployed MVP before Monday morning.',
        toxicTrait: 'Saying "quick weekend side-quest" and casually rewriting an entire stack.',
        prediction: `Next year one of your Sunday ${topLang} builds will accidentally go viral.`,
      };
    },
  },
  {
    id: 'iron-streak-machine',
    title: 'The Iron-Streak Machine',
    summary: 'Relentless daily coding consistency and long unbroken streaks',
    priority: 11,
    score(p) {
      const qualifies = p.longestStreakDays >= 14 || (p.longestStreakDays >= 10 && p.activeDays >= 20);
      if (!qualifies) return 0;
      const streakBonus = clamp((p.longestStreakDays - 10) * 1.6, 0, 32);
      const daysBonus = clamp(p.activeDays * 0.14, 0, 14);
      return clamp(45 + streakBonus + daysBonus, 0, 90);
    },
    build(p) {
      const topLang = p.topLanguages[0]?.language ?? 'code';
      return {
        tagline: `${p.longestStreakDays}-day unbroken streak across ${p.activeDays} active days — pure compounding.`,
        superpower: 'Showing up every single day until impossible projects look effortless.',
        toxicTrait: 'Opening a terminal at 11:52 PM just to protect the heatmap streak.',
        prediction: `Next year your ${topLang} contribution graph will look like an emerald wall.`,
      };
    },
  },
  {
    id: 'polyglot-prompt-slinger',
    title: 'The Polyglot Prompt-Slinger',
    summary: 'Code-switching seamlessly across multiple human languages while prompting',
    priority: 10,
    score(p) {
      const langs = p.tone.languageMix.languages.filter((l) => l.code !== 'other');
      const secondary = langs[1]?.percent ?? 0;
      const significant = langs.filter((l) => l.percent >= 8).length;
      if (secondary < 15 && significant < 3) return 0;
      const secBonus = clamp((secondary - 12) * 1.1, 0, 26);
      const countBonus = clamp((significant - 1) * 10, 0, 22);
      return clamp(44 + secBonus + countBonus, 0, 90);
    },
    build(p) {
      const names = p.tone.languageMix.languages
        .filter((l) => l.code !== 'other')
        .slice(0, 3)
        .map((l) => l.name)
        .join(' + ');
      return {
        tagline: `Switching fluidly across ${names || 'multiple languages'} mid-debug without missing a beat.`,
        superpower: 'Explaining edge cases in whichever language captures the bug fastest.',
        toxicTrait: 'Writing variable names in English, comments in another language, and panic prompts in a third.',
        prediction: 'Next year you will invent a brand-new bilingual shorthand only LLMs understand.',
      };
    },
  },
  {
    id: 'terminal-necromancer',
    title: 'The Terminal Necromancer',
    summary: 'Heavy shell command automation paired with relentless debugging',
    priority: 9,
    score(p) {
      const shellShare = getToolShare(p.toolBreakdown, 'shell');
      if (p.totalToolCalls < 20 || shellShare < 32) return 0;
      return clamp(46 + (shellShare - 32) * 1.35 + clamp(p.tone.urgencySpikes * 0.8, 0, 10), 0, 89);
    },
    build(p) {
      const shellShare = Math.round(getToolShare(p.toolBreakdown, 'shell'));
      return {
        tagline: `${shellShare}% of all tool calls hit the terminal — reviving broken builds from the dead.`,
        superpower: 'Letting the agent run tests, grep logs, and iterate until exit code 0.',
        toxicTrait: 'Watching bash output fly past at 200 lines/sec and whispering "looks fine."',
        prediction: 'Next year you will forget what half your GUI menus even look like.',
      };
    },
  },
  {
    id: 'codebase-cartographer',
    title: 'The Codebase Cartographer',
    summary: 'Methodical read-and-search explorer mapping entire repos before editing',
    priority: 8,
    score(p) {
      const exploreShare =
        getToolShare(p.toolBreakdown, 'file_read') + getToolShare(p.toolBreakdown, 'search');
      if (p.totalToolCalls < 20 || exploreShare < 55) return 0;
      return clamp(45 + (exploreShare - 55) * 1.25, 0, 88);
    },
    build(p) {
      const exploreShare = Math.round(
        getToolShare(p.toolBreakdown, 'file_read') + getToolShare(p.toolBreakdown, 'search'),
      );
      return {
        tagline: `${exploreShare}% of tool calls were reads and searches — measure ten times, edit once.`,
        superpower: 'Mapping sprawling legacy repos in minutes with zero blind edits.',
        toxicTrait: 'Auditing twelve files before changing a single boolean flag.',
        prediction: 'Next year your teammates will ask your agent where everything lives before asking Git.',
      };
    },
  },
  {
    id: 'surgical-diff-artisan',
    title: 'The Surgical Diff Artisan',
    summary: 'Edit-heavy builder shipping tight, disciplined code changes with low chaos',
    priority: 7,
    score(p) {
      const editShare = getToolShare(p.toolBreakdown, 'file_edit');
      const panicRatio = p.tone.urgencySpikes / Math.max(1, p.totalPrompts);
      if (p.totalToolCalls < 20 || editShare < 38 || panicRatio > 0.2) return 0;
      return clamp(45 + (editShare - 38) * 1.3, 0, 88);
    },
    build(p) {
      const editShare = Math.round(getToolShare(p.toolBreakdown, 'file_edit'));
      const topLang = p.topLanguages[0]?.language ?? 'code';
      return {
        tagline: `${editShare}% pure file edits — clean ${topLang} diffs with minimal wasted motion.`,
        superpower: 'Landing surgical refactors without triggering a cascade of mystery regressions.',
        toxicTrait: 'Refusing to merge until every helper function looks museum-grade.',
        prediction: `Next year your ${topLang} PRs will get approved with a single "LGTM" in 90 seconds.`,
      };
    },
  },
  {
    id: 'marathon-refactorer',
    title: 'The Marathon Refactorer',
    summary: 'Long, immersive multi-turn sessions and marathon debugging arcs',
    priority: 6,
    score(p) {
      const marathonRatio = p.sessionDepth.deepMarathons / Math.max(1, p.humanSessions);
      const bigSpiral = Boolean(
        p.longestSpiral && (p.longestSpiral.durationMinutes >= 90 || p.longestSpiral.turns >= 30),
      );
      if (marathonRatio < 0.45 && !bigSpiral) return 0;
      const ratioScore = clamp(marathonRatio * 52, 0, 34);
      const spiralScore = p.longestSpiral ? clamp(p.longestSpiral.durationMinutes * 0.14, 0, 22) : 0;
      return clamp(38 + ratioScore + spiralScore, 0, 88);
    },
    build(p) {
      const mins = p.longestSpiral?.durationMinutes ?? 90;
      return {
        tagline: `Locked into ${p.sessionDepth.deepMarathons} deep marathons — peak boss fight lasted ${mins} minutes.`,
        superpower: 'Outlasting gnarly architectural knots until the entire branch snaps together.',
        toxicTrait: 'Refusing to open a fresh thread even after 80 turns of plot twists.',
        prediction: 'Next year you will finally remember `/compact` halfway through the marathon.',
      };
    },
  },
  {
    id: 'tactical-one-shot-sniper',
    title: 'The Tactical One-Shot Sniper',
    summary: 'Ultra-short, surgical sessions that nail the answer in 1–3 prompts',
    priority: 5,
    score(p) {
      const snipeRatio = p.sessionDepth.quickSnipes / Math.max(1, p.humanSessions);
      if (p.humanSessions < 10 || snipeRatio < 0.55 || p.sessionDepth.avgPromptsPerSession > 3.5) {
        return 0;
      }
      return clamp(46 + (snipeRatio - 0.55) * 85, 0, 87);
    },
    build(p) {
      const snipePct = Math.round((p.sessionDepth.quickSnipes / Math.max(1, p.humanSessions)) * 100);
      return {
        tagline: `${snipePct}% quick-snipe sessions averaging ${p.sessionDepth.avgPromptsPerSession} prompts — in, out, shipped.`,
        superpower: 'Extracting exact answers and clean patches without burning an afternoon.',
        toxicTrait: 'Closing the tab the millisecond the code compiles, no goodbyes.',
        prediction: 'Next year your average prompt-to-commit time will drop below boiling water.',
      };
    },
  },
  {
    id: 'rubber-duck-philosopher',
    title: 'The Rubber-Duck Philosopher',
    summary: 'Socratic thinker using AI to stress-test trade-offs and design decisions',
    priority: 4,
    score(p) {
      const planningShare = getToolShare(p.toolBreakdown, 'planning');
      if (p.tone.questionRatio < 0.42 && p.tone.promptingStyle !== 'Socratic Pair-Programmer') {
        return 0;
      }
      return clamp(46 + (p.tone.questionRatio - 0.35) * 75 + clamp(planningShare * 0.5, 0, 14), 0, 86);
    },
    build(p) {
      const qPct = Math.round(p.tone.questionRatio * 100);
      return {
        tagline: `${qPct}% of your prompts were questions — turning AI into a 24/7 staff-engineer sounding board.`,
        superpower: 'Catching bad architecture decisions in conversation before writing a single line.',
        toxicTrait: 'Debating three state-management patterns for 40 minutes on a two-button page.',
        prediction: 'Next year your ADRs will be cleaner than most production codebases.',
      };
    },
  },
  {
    id: 'no-small-talk-shipper',
    title: 'The No-Small-Talk Shipper',
    summary: 'Zero pleasantries, blunt directives, pure execution speed',
    priority: 3,
    score(p) {
      if (p.tone.politenessScore > 38 || p.totalPrompts < 20) return 0;
      return clamp(48 + (38 - p.tone.politenessScore) * 1.25, 0, 86);
    },
    build(p) {
      const topLang = p.topLanguages[0]?.language ?? 'code';
      return {
        tagline: `Politeness ${p.tone.politenessScore}/100 — zero small talk, pure ${topLang} execution energy.`,
        superpower: 'Cutting straight to requirements with zero filler tokens wasted.',
        toxicTrait: 'Treating a trillion-parameter neural network like a reluctant vending machine.',
        prediction: `Next year you will ship 2x more ${topLang} — and still say "please" zero times.`,
      };
    },
  },
  {
    id: 'high-velocity-vibe-commander',
    title: 'The High-Velocity Vibe Commander',
    summary: 'Ultra-terse prompts generating huge shipping velocity per keystroke',
    priority: 2,
    score(p) {
      if (p.tone.promptingStyle !== 'Vibe Commander' && p.tone.avgPromptWords > 16) return 0;
      if (p.totalPrompts < 15) return 0;
      const brevityBonus = clamp((17 - p.tone.avgPromptWords) * 2.4, 0, 28);
      return clamp(46 + brevityBonus, 0, 84);
    },
    build(p) {
      const topLang = p.topLanguages[0]?.language ?? 'code';
      return {
        tagline: `Maximum ${topLang} output at just ${p.tone.avgPromptWords} words per prompt.`,
        superpower: 'Shipping working prototypes in 20 minutes that used to take an entire weekend.',
        toxicTrait: 'Typing "fix it" with zero context and expecting psychic telepathy.',
        prediction: `Next year you'll ship an entire ${topLang} app with four-word prompts and pure vibes.`,
      };
    },
  },
  {
    id: 'prompt-cache-alchemist',
    title: 'The Prompt-Cache Alchemist',
    summary: 'Master of long-context prompt caching and massive input savings',
    priority: 1,
    score(p) {
      const hasRealVolume = p.estimatedCacheSavingsUsd >= 20 || p.tokens.total >= 1_000_000;
      if (p.cacheHitRatePercent < 65 || !hasRealVolume) return 0;
      // Intentionally capped at 80 so ultra-distinct behavioral archetypes can shine over routine caching
      return clamp(46 + (p.cacheHitRatePercent - 65) * 1.15, 0, 80);
    },
    build(p) {
      return {
        tagline: `${p.cacheHitRatePercent}% cache hit rate — your context window owes you rent.`,
        superpower: 'Squeezing absurd mileage and API savings out of deep agent sessions.',
        toxicTrait: 'Running a 90-turn session instead of opening a fresh chat.',
        prediction: 'Next year your cache savings alone will fund a year of specialty coffee.',
      };
    },
  },
];

export const ARCHETYPE_CATALOG: readonly TitleCatalogEntry[] = [
  ...ARCHETYPE_CANDIDATES.map(({ id, title, summary }) => ({ id, title, summary })),
  {
    id: 'full-stack-ai-whisperer',
    title: 'The Full-Stack AI Whisperer',
    summary: 'Balanced all-rounder blending shipping speed, clean context, and calm execution',
  },
];

function buildRoastLines(period: ArchetypePeriodInput): string[] {
  const candidates: string[] = [];

  if (period.promptHallOfFame.shortestLazy && period.promptHallOfFame.shortestLazy.wordCount <= 3) {
    candidates.push(
      `Your shortest prompt was literally "${period.promptHallOfFame.shortestLazy.text}". Bold of you to treat an LLM like a mind reader.`,
    );
  } else {
    candidates.push(
      `You averaged ${period.tone.avgPromptWords} words per prompt — basically pair-programming via mini essays.`,
    );
  }

  if (period.tone.pleaseCount + period.tone.thanksCount >= 10) {
    candidates.push(
      `You said "please" or "thanks" ${period.tone.pleaseCount + period.tone.thanksCount} times. When the robots take over, you're getting VIP treatment.`,
    );
  } else {
    candidates.push(
      `Politeness score: ${period.tone.politenessScore}/100. Zero small talk, pure shipping energy.`,
    );
  }

  const mcpCount = getToolCount(period.toolBreakdown, 'mcp');
  const totalSlash = period.tone.topSlashCommands.reduce((s, c) => s + c.count, 0);

  if (period.subagentRuns >= 8) {
    candidates.push(
      `You spawned ${period.subagentRuns} background subagents to do your chores. True senior-engineer delegation energy.`,
    );
  } else if (mcpCount >= 15) {
    candidates.push(
      `${mcpCount.toLocaleString()} MCP calls — at this point your agent has more integrations than your CI pipeline.`,
    );
  } else if (period.weekendPercent >= 40) {
    candidates.push(
      `${period.weekendPercent}% of your prompts fired on weekends. Rest days are apparently optional.`,
    );
  } else if (totalSlash >= 12 && period.tone.topSlashCommands[0]) {
    candidates.push(
      `You ran ${period.tone.topSlashCommands[0].command} ${period.tone.topSlashCommands[0].count} times. Your keyboard's "/" key deserves hazard pay.`,
    );
  } else if (period.activeSources.length >= 3) {
    candidates.push(
      `You bounced across ${period.activeSources.length} different AI agents. Commitment issues? No, you call it "multi-model orchestration."`,
    );
  } else if (period.longestSpiral && period.longestSpiral.durationMinutes >= 45) {
    candidates.push(
      `Your longest debugging spiral lasted ${period.longestSpiral.durationMinutes} minutes and ${period.longestSpiral.turns} turns. Character development!`,
    );
  } else if (period.longestStreakDays >= 14) {
    candidates.push(
      `A ${period.longestStreakDays}-day coding streak? Either unstoppable discipline or mild heatmap addiction.`,
    );
  } else {
    candidates.push(
      `Peak coding hour: ${period.peakHourLabel} (${period.chronotypeBadge}). Consistency is a superpower.`,
    );
  }

  return candidates.slice(0, 3);
}

export function scoreArchetypes(
  period: ArchetypePeriodInput,
): Array<{ id: string; title: string; score: number; priority: number }> {
  return ARCHETYPE_CANDIDATES.map((candidate) => ({
    id: candidate.id,
    title: candidate.title,
    score: Math.round(candidate.score(period) * 10) / 10,
    priority: candidate.priority,
  })).sort((a, b) => b.score - a.score || b.priority - a.priority);
}

export function buildDeterministicArchetype(period: ArchetypePeriodInput): ArchetypeResult {
  const topLang = period.topLanguages[0]?.language ?? 'Code';
  const topModel = period.mostLoyalModel?.displayName ?? 'AI';

  let bestCandidate: ArchetypeCandidate | null = null;
  let bestScore = 0;

  for (const candidate of ARCHETYPE_CANDIDATES) {
    const score = candidate.score(period);
    if (
      score > bestScore ||
      (score === bestScore &&
        score > 0 &&
        bestCandidate !== null &&
        candidate.priority > bestCandidate.priority)
    ) {
      bestScore = score;
      bestCandidate = candidate;
    }
  }

  const roastLines = buildRoastLines(period);
  const toneSummary = `${period.tone.politenessLabel} · ${period.tone.promptingStyle}`;

  if (bestCandidate && bestScore >= 40) {
    const built = bestCandidate.build(period);
    return {
      title: bestCandidate.title,
      tagline: built.tagline,
      superpower: built.superpower,
      toxicTrait: built.toxicTrait,
      toneSummary,
      roastLines,
      prediction: built.prediction,
      enhancedByAi: false,
    };
  }

  return {
    title: 'The Full-Stack AI Whisperer',
    tagline: `Fluent in ${topLang} and powered by ${topModel}.`,
    superpower: 'Turning vague half-baked ideas into working commits at warp speed.',
    toxicTrait: 'Saying "one quick tweak" at 11:45 PM and looking up at 2:30 AM.',
    toneSummary,
    roastLines,
    prediction: `Next year you'll ship 2x faster in ${topLang} — and still forget to hydrate during debugging marathons.`,
    enhancedByAi: false,
  };
}
