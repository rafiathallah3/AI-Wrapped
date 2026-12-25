import { describe, expect, it } from 'vitest';
import {
  ARCHETYPE_CATALOG,
  CHRONOTYPE_CATALOG,
  buildDeterministicArchetype,
  classifyCacheBadge,
  classifyChronotype,
  classifyFocusProfile,
  classifyToolPersonality,
  classifyWeekdayBadge,
  type ArchetypePeriodInput,
  type ToolCategory,
} from '../src/index.js';

function makeBasePeriod(overrides: Partial<ArchetypePeriodInput> = {}): ArchetypePeriodInput {
  const base: ArchetypePeriodInput = {
    id: '2026',
    label: '2026 Wrapped',
    fromDate: '2026-01-01T00:00:00Z',
    toDate: '2026-12-25T00:00:00Z',
    totalSessions: 40,
    humanSessions: 38,
    subagentRuns: 2,
    totalPrompts: 200,
    totalTurns: 400,
    activeDays: 45,
    distinctProjects: 5,
    distinctModels: 2,
    activeSources: ['claude-code'],
    tokens: {
      input: 500_000,
      output: 200_000,
      cacheRead: 300_000,
      cacheWrite: 100_000,
      reasoning: 0,
      total: 1_100_000,
      estimatedRatio: 0,
    },
    estimatedApiValueUsd: 12,
    novelEquivalents: 11,
    equivalencies: {
      typingHoursSaved: 25,
      icedCoffees: 2,
      lotrTrilogies: 1.8,
      floppyDisks: 3,
    },
    cacheHitRatePercent: 30,
    estimatedCacheSavingsUsd: 4,
    cacheBadgeTitle: 'Warm Cache Tactician',
    cacheBadgeSubtitle: 'Healthy blend.',
    dailyActivity: [],
    busiestDay: null,
    topProjects: [],
    topLanguages: [{ language: 'TypeScript', count: 100, sharePercent: 70, color: '#3178C6' }],
    monthlyEra: [],
    topModels: [
      {
        model: 'claude-sonnet-4-6',
        displayName: 'Claude Sonnet 4.6',
        source: 'claude-code',
        turns: 200,
        totalTokens: 1_100_000,
        estimatedCostUsd: 12,
        sharePercent: 100,
      },
    ],
    sourceShare: [
      {
        source: 'claude-code',
        displayName: 'Claude Code',
        sessions: 38,
        tokens: 1_100_000,
        sharePercent: 100,
      },
    ],
    mostLoyalModel: {
      model: 'claude-sonnet-4-6',
      displayName: 'Claude Sonnet 4.6',
      source: 'claude-code',
      turns: 200,
      totalTokens: 1_100_000,
      estimatedCostUsd: 12,
      sharePercent: 100,
    },
    eraHeadline: 'All-In on Claude Code',
    totalToolCalls: 100,
    toolBreakdown: [
      { category: 'file_edit', label: 'File Edits', count: 25, sharePercent: 25 },
      { category: 'file_read', label: 'Code Reading', count: 25, sharePercent: 25 },
      { category: 'shell', label: 'Terminal & Shell', count: 25, sharePercent: 25 },
      { category: 'search', label: 'Codebase Search', count: 25, sharePercent: 25 },
    ],
    toolPersonalityTitle: 'File Surgeon',
    toolPersonalitySubtitle: 'Precision diffs.',
    hourlyDistribution: Array.from({ length: 24 }, (_, h) => (h === 15 ? 40 : 4)),
    weekdayDistribution: [8, 35, 35, 35, 35, 35, 17],
    weekdayBreakdown: [],
    weekendPercent: 12.5,
    weekdayBadge: 'Weekday Shipper',
    peakHour: 15,
    peakHourLabel: '3 PM',
    peakWeekday: 'Wednesday',
    longestStreakDays: 5,
    lateNightPercent: 4,
    chronotypeBadge: 'Afternoon Flow Architect',
    chronotypeSubtitle: 'Deep focus.',
    sessionDepth: {
      quickSnipes: 12,
      flowSessions: 20,
      deepMarathons: 6,
      avgPromptsPerSession: 5.3,
      focusTitle: 'Balanced Flow Builder',
      focusSubtitle: 'Balanced.',
    },
    tone: {
      politenessScore: 55,
      politenessLabel: 'Crisp & Direct Operator',
      pleaseCount: 5,
      thanksCount: 5,
      sorryCount: 1,
      urgencySpikes: 1,
      questionRatio: 0.2,
      avgPromptWords: 28,
      medianPromptWords: 24,
      promptingStyle: 'Balanced Collaborator',
      promptingStyleDescription: 'Clean mix.',
      topKeywords: [],
      topCatchphrases: [],
      topSlashCommands: [],
      languageMix: {
        englishPercent: 100,
        indonesianPercent: 0,
        languages: [{ code: 'en', name: 'English', percent: 100 }],
        label: 'English-First Builder',
      },
    },
    longestSpiral: null,
    promptHallOfFame: { shortestLazy: null, longestSpec: null },
  };

  return {
    ...base,
    ...overrides,
    tokens: { ...base.tokens, ...(overrides.tokens ?? {}) },
    sessionDepth: { ...base.sessionDepth, ...(overrides.sessionDepth ?? {}) },
    tone: {
      ...base.tone,
      ...(overrides.tone ?? {}),
      languageMix: {
        ...base.tone.languageMix,
        ...(overrides.tone?.languageMix ?? {}),
      },
    },
  };
}

describe('Expanded Titles, Archetypes & Chronotypes Engine', () => {
  it('enforces catalog sizing, terminal width budgets, and zero Archetype/Chronotype collisions', () => {
    expect(ARCHETYPE_CATALOG).toHaveLength(20);
    expect(CHRONOTYPE_CATALOG).toHaveLength(12);

    const archetypeSet = new Set(ARCHETYPE_CATALOG.map((a) => a.title.toLowerCase()));
    const chronotypeSet = new Set(CHRONOTYPE_CATALOG.map((c) => c.title.toLowerCase()));

    for (const a of ARCHETYPE_CATALOG) {
      expect(a.title.length).toBeLessThanOrEqual(38);
      expect(chronotypeSet.has(a.title.toLowerCase())).toBe(false);
    }

    for (const c of CHRONOTYPE_CATALOG) {
      expect(c.title.length).toBeLessThanOrEqual(24);
      expect(archetypeSet.has(c.title.toLowerCase())).toBe(false);
    }
  });

  it('triggers all 20 Developer Archetypes accurately on matching telemetry profiles', () => {
    const cases: Array<[string, Partial<ArchetypePeriodInput>]> = [
      [
        'The 3 AM Debugging Goblin',
        {
          peakHour: 3,
          peakHourLabel: '3 AM',
          lateNightPercent: 34,
          tone: { ...makeBasePeriod().tone, urgencySpikes: 12 },
        },
      ],
      [
        'The Swarm Overlord',
        {
          subagentRuns: 42,
          humanSessions: 50,
          toolBreakdown: [
            { category: 'agent', label: 'Subagents & Swarms', count: 35, sharePercent: 35 },
          ],
        },
      ],
      [
        'The MCP Conductor',
        {
          totalToolCalls: 120,
          toolBreakdown: [
            { category: 'mcp', label: 'MCP Integrations', count: 55, sharePercent: 45.8 },
          ],
        },
      ],
      [
        'The Multi-Model Nomad',
        {
          activeSources: ['antigravity', 'claude-code', 'codex', 'opencode'],
          distinctModels: 7,
          sourceShare: [
            { source: 'antigravity', displayName: 'Antigravity', sessions: 15, tokens: 350_000, sharePercent: 35 },
            { source: 'claude-code', displayName: 'Claude Code', sessions: 12, tokens: 300_000, sharePercent: 30 },
            { source: 'codex', displayName: 'Codex CLI', sessions: 10, tokens: 200_000, sharePercent: 20 },
            { source: 'opencode', displayName: 'OpenCode', sessions: 8, tokens: 150_000, sharePercent: 15 },
          ],
        },
      ],
      [
        'The Slash-Command Sorcerer',
        {
          totalPrompts: 100,
          tone: {
            ...makeBasePeriod().tone,
            topSlashCommands: [
              { command: '/plan', count: 18 },
              { command: '/compact', count: 14 },
              { command: '/review', count: 9 },
            ],
          },
        },
      ],
      [
        'The Apologetic Token Baron',
        {
          tokens: { ...makeBasePeriod().tokens, total: 180_000_000 },
          estimatedApiValueUsd: 240,
          tone: { ...makeBasePeriod().tone, politenessScore: 91, pleaseCount: 80, thanksCount: 65 },
        },
      ],
      [
        'The Polite Systems Architect',
        {
          tone: {
            ...makeBasePeriod().tone,
            politenessScore: 84,
            avgPromptWords: 78,
            promptingStyle: 'Spec Architect',
          },
        },
      ],
      [
        'The Weekend Launch Demon',
        {
          weekendPercent: 64,
          totalPrompts: 120,
        },
      ],
      [
        'The Iron-Streak Machine',
        {
          longestStreakDays: 34,
          activeDays: 95,
        },
      ],
      [
        'The Polyglot Prompt-Slinger',
        {
          tone: {
            ...makeBasePeriod().tone,
            languageMix: {
              englishPercent: 52,
              indonesianPercent: 34,
              languages: [
                { code: 'en', name: 'English', percent: 52 },
                { code: 'id', name: 'Indonesian', percent: 34 },
                { code: 'ja', name: 'Japanese', percent: 14 },
              ],
              label: 'Polyglot Prompter',
            },
          },
        },
      ],
      [
        'The Terminal Necromancer',
        {
          totalToolCalls: 150,
          toolBreakdown: [
            { category: 'shell', label: 'Terminal & Shell', count: 90, sharePercent: 60 },
          ],
        },
      ],
      [
        'The Codebase Cartographer',
        {
          totalToolCalls: 140,
          toolBreakdown: [
            { category: 'file_read', label: 'Code Reading', count: 55, sharePercent: 39.3 },
            { category: 'search', label: 'Codebase Search', count: 55, sharePercent: 39.3 },
          ],
        },
      ],
      [
        'The Surgical Diff Artisan',
        {
          totalToolCalls: 140,
          toolBreakdown: [
            { category: 'file_edit', label: 'File Edits', count: 92, sharePercent: 65.7 },
          ],
        },
      ],
      [
        'The Marathon Refactorer',
        {
          humanSessions: 20,
          sessionDepth: {
            ...makeBasePeriod().sessionDepth,
            quickSnipes: 1,
            flowSessions: 4,
            deepMarathons: 15,
            avgPromptsPerSession: 18,
          },
          longestSpiral: {
            sessionId: 'sp1',
            projectName: 'monorepo',
            projectCodename: 'Project Atlas',
            source: 'claude-code',
            startedAt: '2026-08-01T14:00:00Z',
            durationMinutes: 185,
            turns: 64,
            userPrompts: 24,
            totalTokens: 9_000_000,
            isLateNight: false,
          },
        },
      ],
      [
        'The Tactical One-Shot Sniper',
        {
          humanSessions: 60,
          sessionDepth: {
            ...makeBasePeriod().sessionDepth,
            quickSnipes: 52,
            flowSessions: 6,
            deepMarathons: 2,
            avgPromptsPerSession: 1.9,
          },
        },
      ],
      [
        'The Rubber-Duck Philosopher',
        {
          tone: {
            ...makeBasePeriod().tone,
            questionRatio: 0.76,
            promptingStyle: 'Socratic Pair-Programmer',
          },
        },
      ],
      [
        'The No-Small-Talk Shipper',
        {
          totalPrompts: 150,
          tone: { ...makeBasePeriod().tone, politenessScore: 14, pleaseCount: 0, thanksCount: 0 },
        },
      ],
      [
        'The High-Velocity Vibe Commander',
        {
          totalPrompts: 120,
          tone: {
            ...makeBasePeriod().tone,
            avgPromptWords: 7,
            promptingStyle: 'Vibe Commander',
          },
        },
      ],
      [
        'The Prompt-Cache Alchemist',
        {
          cacheHitRatePercent: 89.4,
          estimatedCacheSavingsUsd: 412,
          tokens: { ...makeBasePeriod().tokens, total: 24_000_000 },
        },
      ],
      ['The Full-Stack AI Whisperer', {}],
    ];

    for (const [expectedTitle, overrides] of cases) {
      const result = buildDeterministicArchetype(makeBasePeriod(overrides));
      expect(result.title).toBe(expectedTitle);
      expect(result.tagline.length).toBeGreaterThan(10);
      expect(result.superpower.length).toBeGreaterThan(10);
      expect(result.toxicTrait.length).toBeGreaterThan(10);
      expect(result.roastLines.length).toBe(3);
    }
  });

  it('classifies all 12 Chronotypes (3 pattern-based + 9 peak-hour windows)', () => {
    // 1. Sleepless Daemon (flat across all 24h)
    const flatHourly = Array.from({ length: 24 }, () => 5);
    expect(
      classifyChronotype({
        hourlyDistribution: flatHourly,
        peakHour: 14,
        peakHourLabel: '2 PM',
        peakWeekday: 'Tuesday',
        lateNightPercent: 20.8,
      }).badge,
    ).toBe('Sleepless Daemon');

    // 2. Split-Shift Cyborg (morning + late-night, empty afternoon)
    const bimodal = Array.from({ length: 24 }, (_, h) => {
      if (h >= 8 && h <= 11) return 15;
      if (h >= 22 || h <= 1) return 15;
      return 0;
    });
    expect(
      classifyChronotype({
        hourlyDistribution: bimodal,
        peakHour: 10,
        peakHourLabel: '10 AM',
        peakWeekday: 'Thursday',
        lateNightPercent: 25,
      }).badge,
    ).toBe('Split-Shift Cyborg');

    // 3. Vampire Shift Regular (>=35% after midnight, peak outside 1..3 AM)
    const vampire = Array.from({ length: 24 }, (_, h) => {
      if (h === 23) return 28;
      if (h >= 0 && h <= 4) return 12;
      return 1;
    });
    expect(
      classifyChronotype({
        hourlyDistribution: vampire,
        peakHour: 23,
        peakHourLabel: '11 PM',
        peakWeekday: 'Friday',
        lateNightPercent: 56,
      }).badge,
    ).toBe('Vampire Shift Regular');

    // 4..12: All 9 time-window peaks covering 0..23
    const windowCases: Array<[number, string, string]> = [
      [2, '2 AM', 'Witching-Hour Gremlin'],
      [4, '4 AM', 'Pre-Dawn Forgemaster'],
      [7, '7 AM', 'Sunrise First-Committer'],
      [10, '10 AM', 'Morning Standup Sprinter'],
      [12, '12 PM', 'High-Noon Shipper'],
      [15, '3 PM', 'Afternoon Flow Architect'],
      [18, '6 PM', 'Golden Hour Hacker'],
      [20, '8 PM', 'After-Hours Side-Quester'],
      [23, '11 PM', 'Midnight Pulse Coder'],
      [0, '12 AM', 'Midnight Pulse Coder'],
    ];

    for (const [peakHour, peakHourLabel, expected] of windowCases) {
      const dist = Array.from({ length: 24 }, (_, h) => (h === peakHour ? 30 : 0));
      const res = classifyChronotype({
        hourlyDistribution: dist,
        peakHour,
        peakHourLabel,
        peakWeekday: 'Wednesday',
        lateNightPercent: peakHour <= 4 ? 20 : 0,
      });
      expect(res.badge).toBe(expected);
    }
  });

  it('covers secondary badge gap-fills for MCP, file_read, cache, weekday, and focus', () => {
    const toolCases: Array<[ToolCategory, string]> = [
      ['mcp', 'MCP Integrator'],
      ['file_read', 'Context Librarian'],
      ['search', 'Codebase Archaeologist'],
      ['shell', 'Shell Gremlin'],
      ['file_edit', 'File Surgeon'],
      ['planning', 'Blueprint Strategist'],
      ['agent', 'Fleet Commander'],
      ['web', 'Docs & Web Hound'],
    ];
    for (const [cat, title] of toolCases) {
      expect(
        classifyToolPersonality([{ category: cat, label: cat, count: 10, sharePercent: 100 }]).title,
      ).toBe(title);
    }

    expect(classifyCacheBadge(88.4).title).toBe('Prompt-Cache Legend');
    expect(classifyCacheBadge(74).title).toBe('Cache Hit Grandmaster');
    expect(classifyWeekdayBadge([40, 10, 10, 10, 10, 10, 10], 50, 100)).toBe('Sunday-Night Shipper');
    expect(classifyWeekdayBadge([0, 20, 20, 20, 20, 20, 2], 2, 102)).toBe('9-to-5 Purist');
    expect(
      classifyFocusProfile({
        quickSnipes: 5,
        flowSessions: 5,
        deepMarathons: 2,
        humanSessions: 12,
        subagentRuns: 18,
      }).title,
    ).toBe('Swarm Delegator');
  });
});
