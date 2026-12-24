import { describe, expect, it } from 'vitest';
import {
  buildRedactedPromptDigest,
  buildWrappedReport,
  generateDemoReport,
  generateDemoSessions,
  type NormalizedSession,
} from '../src/index.js';

describe('Wrapped Analytics Engine (v2)', () => {
  it('computes all 16 slide datasets including new v2 wraps from demo sessions', () => {
    const report = generateDemoReport(2026);
    expect(report.isDemo).toBe(true);
    expect(report.schemaVersion).toBe('1.1.0');

    const p = report.periods['2026']!;
    expect(p.humanSessions).toBeGreaterThan(80);
    expect(p.equivalencies.typingHoursSaved).toBeGreaterThan(0);
    expect(p.equivalencies.lotrTrilogies).toBeGreaterThan(0);
    expect(p.busiestDay).not.toBeNull();
    expect(p.weekdayBreakdown).toHaveLength(7);
    expect(p.sessionDepth.quickSnipes + p.sessionDepth.flowSessions + p.sessionDepth.deepMarathons).toBe(
      p.humanSessions,
    );
    expect(p.tone.topSlashCommands.length).toBeGreaterThan(0);
    expect(p.tone.topCatchphrases.length).toBeGreaterThan(0);
    expect(p.tone.languageMix.indonesianPercent).toBeGreaterThan(0);
    expect(p.promptHallOfFame.shortestLazy?.text).toBe('fix');
  });

  it('excludes zero-prompt subagents from longestSpiral and filters ad-hoc OS folders from topProjects', () => {
    const sessions: NormalizedSession[] = [
      // Huge 0-prompt subagent touching Downloads — must NOT become longestSpiral or topProject!
      {
        id: 'sub-huge',
        source: 'antigravity',
        projectName: 'Downloads',
        projectPathHash: 'downloads1',
        isAdhocProject: true,
        isSubagent: true,
        startedAt: '2026-12-10T01:00:00Z',
        endedAt: '2026-12-10T05:00:00Z',
        models: ['gemini-4-neon-high'],
        turns: Array.from({ length: 40 }, (_, i) => ({
          id: `sa-${i}`,
          timestamp: new Date(Date.parse('2026-12-10T01:00:00Z') + i * 60_000).toISOString(),
          role: 'assistant' as const,
          text: 'subagent working',
          model: 'gemini-4-neon-high',
          tokens: { input: 1000, output: 200, cacheRead: 5000, cacheWrite: 0 },
          toolCalls: [],
          codeLanguages: [],
        })),
      },
      // Real human session in real repo
      {
        id: 'human-1',
        source: 'antigravity',
        projectName: 'real-repo',
        projectPathHash: 'realrepo1',
        isAdhocProject: false,
        isSubagent: false,
        startedAt: '2026-12-11T15:00:00Z',
        endedAt: '2026-12-11T15:40:00Z',
        models: ['gemini-4-neon-high'],
        turns: [
          { id: 'u1', timestamp: '2026-12-11T15:00:00Z', role: 'user', text: '/plan Hey bro let us fix auth', toolCalls: [], codeLanguages: [] },
          { id: 'a1', timestamp: '2026-12-11T15:05:00Z', role: 'assistant', text: 'Working on it', model: 'gemini-4-neon-high', tokens: { input: 1000, output: 300, cacheRead: 2000, cacheWrite: 0 }, toolCalls: [], codeLanguages: [] },
          { id: 'u2', timestamp: '2026-12-11T15:10:00Z', role: 'user', text: 'Hey bro looks good', toolCalls: [], codeLanguages: [] },
          { id: 'a2', timestamp: '2026-12-11T15:20:00Z', role: 'assistant', text: 'Nice', model: 'gemini-4-neon-high', tokens: { input: 1000, output: 300, cacheRead: 2000, cacheWrite: 0 }, toolCalls: [], codeLanguages: [] },
          { id: 'u3', timestamp: '2026-12-11T15:30:00Z', role: 'user', text: 'Thanks! Ship it', toolCalls: [], codeLanguages: [] },
          { id: 'a3', timestamp: '2026-12-11T15:40:00Z', role: 'assistant', text: 'Shipped', model: 'gemini-4-neon-high', tokens: { input: 1000, output: 300, cacheRead: 2000, cacheWrite: 0 }, toolCalls: [], codeLanguages: [] },
        ],
      },
    ];

    const report = buildWrappedReport({ sessions, adapters: [], warnings: [], now: new Date('2026-12-24T12:00:00Z') });
    const p = report.periods['2026']!;
    expect(p.humanSessions).toBe(1);
    expect(p.subagentRuns).toBe(1);
    expect(p.distinctProjects).toBe(1);
    expect(p.topProjects.map((pr) => pr.name)).toEqual(['real-repo']);
    expect(p.longestSpiral?.sessionId).toBe('human-1');
    expect(p.longestSpiral?.userPrompts).toBe(3);
    expect(p.tone.topSlashCommands[0]).toEqual({ command: '/plan', count: 1 });
  });

  it('filters custom date windows and builds compact redacted digests', () => {
    const sessions = generateDemoSessions(2026);
    const report = buildWrappedReport({
      sessions,
      adapters: [],
      warnings: [],
      requestedWindow: {
        id: 'q4',
        label: 'Q4 2026',
        fromMs: Date.parse('2026-10-01T00:00:00Z'),
        toMs: Date.parse('2026-12-31T23:59:59Z'),
      },
      now: new Date('2026-12-24T12:00:00Z'),
    });

    expect(report.defaultPeriodId).toBe('q4');
    const q4 = report.periods['q4']!;
    const digest = buildRedactedPromptDigest(q4, sessions, 12);
    expect(digest.samplePrompts.length).toBeLessThanOrEqual(12);
    expect(digest.byteSize).toBeLessThan(10_000);
  });

  it('detects multiple human languages and multilingual politeness cues accurately', () => {
    const prompts = [
      'Please refactor the auth middleware',
      'Muchas gracias, por favor arregla este archivo',
      'Merci beaucoup, pourrais-tu corriger ce bug?',
      'Danke, kannst du bitte den Fehler beheben?',
      'テストを修正してください、ありがとうございます',
      '버그를 수정해 주세요 감사합니다',
    ];
    const sessions: NormalizedSession[] = [
      {
        id: 'polyglot-1',
        source: 'claude-code',
        projectName: 'global-app',
        projectPathHash: 'global1',
        startedAt: '2026-12-12T10:00:00Z',
        endedAt: '2026-12-12T10:30:00Z',
        models: ['claude-sonnet-4-6'],
        turns: prompts.flatMap((text, idx) => [
          {
            id: `u-${idx}`,
            timestamp: new Date(Date.parse('2026-12-12T10:00:00Z') + idx * 120_000).toISOString(),
            role: 'user' as const,
            text,
            toolCalls: [],
            codeLanguages: [],
          },
          {
            id: `a-${idx}`,
            timestamp: new Date(Date.parse('2026-12-12T10:01:00Z') + idx * 120_000).toISOString(),
            role: 'assistant' as const,
            text: 'Done',
            model: 'claude-sonnet-4-6',
            tokens: { input: 500, output: 100, cacheRead: 1000, cacheWrite: 0 },
            toolCalls: [],
            codeLanguages: [],
          },
        ]),
      },
    ];

    const report = buildWrappedReport({ sessions, adapters: [], warnings: [], now: new Date('2026-12-25T00:00:00Z') });
    const p = report.periods['2026']!;
    const codes = p.tone.languageMix.languages.map((l) => l.code);
    expect(p.tone.languageMix.label).toBe('Polyglot Prompter');
    expect(codes).toContain('en');
    expect(codes).toContain('es');
    expect(p.tone.pleaseCount).toBeGreaterThanOrEqual(5);
    expect(p.tone.thanksCount).toBeGreaterThanOrEqual(4);
  });
});
