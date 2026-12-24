import type {
  AdapterSummary,
  AgentSource,
  NormalizedSession,
  NormalizedTurn,
  WrappedReport,
} from '../schema.js';
import { buildWrappedReport } from '../analytics/engine.js';
import { stableHash } from '../privacy/redactor.js';

interface DemoProject {
  name: string;
  files: string[];
  langs: string[];
}

const DEMO_PROJECTS: DemoProject[] = [
  {
    name: 'ai-wrapped',
    files: ['packages/core/src/engine.ts', 'packages/web/src/StoryDeck.tsx', 'packages/cli/src/index.ts'],
    langs: ['typescript', 'tsx'],
  },
  {
    name: 'roshambo-duels',
    files: ['scenes/arena.gd', 'scripts/battle_state.gd', 'shaders/wasteland_crt.gdshader'],
    langs: ['gdscript'],
  },
  {
    name: 'pulse-api',
    files: ['cmd/server/main.go', 'internal/queue/worker.go', 'migrations/001_init.sql'],
    langs: ['go', 'sql'],
  },
  {
    name: 'ml-eval-bench',
    files: ['src/eval_pipeline.py', 'scripts/export_metrics.py'],
    langs: ['python'],
  },
  {
    name: 'dotfiles-nvim',
    files: ['lua/plugins/lsp.lua', 'scripts/bootstrap.sh'],
    langs: ['lua', 'bash'],
  },
];

const DEMO_PROMPTS = [
  '/plan Hey bro, can you please refactor the token deduplication logic so streamed chunks never double-count?',
  'fix',
  'still broken?? why is the websocket reconnecting twice on hot reload',
  'Looks good, thanks! Now could you add a dark kinetic theme and a warm daylight mode for the replay?',
  '/grill-me /plan Hey bro, please design a complete multi-stage ingestion pipeline with strict TypeScript types, read-only SQLite fallback for OpenCode, regex redaction for API keys and local home directory paths, deterministic project codenames for NDA screenshots, and unit tests covering malformed JSONL lines, streaming rewrites, and cache hit savings calculation.',
  'tolong cek kenapa build vite error pas import node:fs di browser bundle',
  'Wait, is there a cleaner way to handle caching without adding Redis? Let us keep it lightweight.',
  'Looks good, makasih bro! Let us run the test suite and verify.',
  'WHY IS THIS STILL RETURNING 401 AFTER REFRESHING THE TOKEN???',
  '/goal Can you write a quick script to benchmark JSONL parsing speed on 50MB transcripts?',
  'Hey bro, make the hero transition feel snappier — like Spotify Wrapped meets Linear.',
  'tolong tambahin keyboard shortcuts for arrow keys and spacebar pause, makasih!',
];

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

export function generateDemoSessions(year = 2026): NormalizedSession[] {
  const rand = seededRandom(20261224);
  const sessions: NormalizedSession[] = [];

  // Simulate an authentic multi-agent arc across the year:
  // Q1: Claude Code + Codex -> Q2: Gemini CLI + OpenCode -> Q3-Q4: Antigravity + Claude Code
  const monthPlans: Array<{ month: number; count: number; sources: Array<{ src: AgentSource; model: string }> }> = [
    { month: 0, count: 6, sources: [{ src: 'claude-code', model: 'claude-3-7-sonnet' }, { src: 'codex', model: 'o4-mini' }] },
    { month: 1, count: 7, sources: [{ src: 'claude-code', model: 'claude-3-7-sonnet' }, { src: 'codex', model: 'gpt-5-codex' }] },
    { month: 2, count: 8, sources: [{ src: 'claude-code', model: 'claude-sonnet-4-5' }, { src: 'opencode', model: 'claude-sonnet-4-5' }] },
    { month: 3, count: 7, sources: [{ src: 'codex', model: 'gpt-5-codex' }, { src: 'gemini-cli', model: 'gemini-2.5-pro' }] },
    { month: 4, count: 9, sources: [{ src: 'gemini-cli', model: 'gemini-2.5-pro' }, { src: 'claude-code', model: 'claude-sonnet-4-5' }] },
    { month: 5, count: 8, sources: [{ src: 'opencode', model: 'claude-sonnet-4-5' }, { src: 'codex', model: 'gpt-5-codex' }] },
    { month: 6, count: 10, sources: [{ src: 'antigravity', model: 'gemini-4-neon-high' }, { src: 'claude-code', model: 'claude-sonnet-4-5' }] },
    { month: 7, count: 11, sources: [{ src: 'antigravity', model: 'gemini-4-neon-high' }, { src: 'codex', model: 'gpt-5-codex' }] },
    { month: 8, count: 12, sources: [{ src: 'antigravity', model: 'gemini-4-neon-high' }, { src: 'claude-code', model: 'claude-opus-4-5' }] },
    { month: 9, count: 13, sources: [{ src: 'antigravity', model: 'gemini-4-neon-high' }, { src: 'opencode', model: 'gemini-2.5-flash' }] },
    { month: 10, count: 14, sources: [{ src: 'antigravity', model: 'gemini-4-neon-high' }, { src: 'claude-code', model: 'claude-sonnet-4-5' }] },
    { month: 11, count: 16, sources: [{ src: 'antigravity', model: 'gemini-4-neon-high' }, { src: 'gemini-cli', model: 'gemini-2.5-pro' }] },
  ];

  // Weighted hours (classic night-owl dev curve with peak around 23:00–02:00 + afternoon coding)
  const peakHours = [23, 0, 1, 2, 14, 15, 16, 21, 22, 1, 0, 19, 10, 11];
  let idx = 0;

  for (const mp of monthPlans) {
    for (let i = 0; i < mp.count; i++) {
      idx += 1;
      const day = Math.min(28, 1 + Math.floor((i * 27) / mp.count) + Math.floor(rand() * 2));
      const hour = peakHours[Math.floor(rand() * peakHours.length)] ?? 22;
      const minute = Math.floor(rand() * 55);
      const start = new Date(year, mp.month, day, hour, minute, 0);

      const pickedSource = mp.sources[i % mp.sources.length]!;
      const projectIdx = i % 3 === 0 ? 0 : Math.floor(rand() * DEMO_PROJECTS.length);
      const proj = DEMO_PROJECTS[projectIdx] ?? DEMO_PROJECTS[0]!;

      // Make one iconic late-night marathon session in December
      const isMarathon = mp.month === 11 && i === 5;
      const turnPairs = isMarathon ? 26 : 3 + Math.floor(rand() * 7);
      const turns: NormalizedTurn[] = [];
      let cursorMs = start.getTime();

      for (let t = 0; t < turnPairs; t++) {
        const promptText =
          isMarathon && t === 4
            ? 'WHY IS THIS STILL RETURNING 401 AFTER REFRESHING THE TOKEN???'
            : DEMO_PROMPTS[(idx + t * 3) % DEMO_PROMPTS.length]!;

        turns.push({
          id: `demo-u-${idx}-${t}`,
          timestamp: new Date(cursorMs).toISOString(),
          role: 'user',
          text: promptText,
          toolCalls: [],
          codeLanguages: [],
        });

        cursorMs += (isMarathon ? 4 : 2 + Math.floor(rand() * 4)) * 60_000;

        const targetFile = proj.files[t % proj.files.length]!;
        const toolRoll = rand();
        const toolCall =
          toolRoll < 0.28
            ? { name: 'edit_file', category: 'file_edit' as const, filePath: targetFile }
            : toolRoll < 0.48
              ? { name: 'run_command', category: 'shell' as const }
              : toolRoll < 0.66
                ? { name: 'read_file', category: 'file_read' as const, filePath: targetFile }
                : toolRoll < 0.78
                  ? { name: 'batch_search', category: 'search' as const }
                  : toolRoll < 0.89
                    ? { name: 'update_steps', category: 'planning' as const }
                    : toolRoll < 0.95
                      ? { name: 'call_mcp_tool', category: 'mcp' as const }
                      : { name: 'search_web', category: 'web' as const };

        const input = 1_800 + Math.floor(rand() * 4_500);
        const cacheRead = Math.floor((8_000 + t * 6_500) * (0.7 + rand() * 0.6));
        const cacheWrite = t === 0 ? 9_500 + Math.floor(rand() * 6_000) : Math.floor(rand() * 1_500);
        const output = 650 + Math.floor(rand() * 2_200);

        turns.push({
          id: `demo-a-${idx}-${t}`,
          timestamp: new Date(cursorMs).toISOString(),
          role: 'assistant',
          text: `Updated \`${targetFile}\` and verified.\n\`\`\`${proj.langs[0]}\nexport const ok = true;\n\`\`\``,
          model: pickedSource.model,
          tokens: { input, output, cacheRead, cacheWrite },
          toolCalls: [toolCall],
          codeLanguages: proj.langs,
        });

        cursorMs += (1 + Math.floor(rand() * 3)) * 60_000;
      }

      sessions.push({
        id: `demo-session-${idx}`,
        source: pickedSource.src,
        projectName: proj.name,
        projectPathHash: stableHash(`/demo/${proj.name}`),
        startedAt: turns[0]!.timestamp,
        endedAt: turns[turns.length - 1]!.timestamp,
        models: [pickedSource.model],
        turns,
      });
    }
  }

  return sessions;
}

export function generateDemoReport(year = 2026): WrappedReport {
  const sessions = generateDemoSessions(year);
  const countBySource = new Map<AgentSource, number>();
  for (const s of sessions) {
    countBySource.set(s.source, (countBySource.get(s.source) ?? 0) + 1);
  }

  const adapters: AdapterSummary[] = [
    { id: 'antigravity', displayName: 'Antigravity', filesScanned: countBySource.get('antigravity') ?? 0, sessionsFound: countBySource.get('antigravity') ?? 0, warnings: 0 },
    { id: 'claude-code', displayName: 'Claude Code', filesScanned: countBySource.get('claude-code') ?? 0, sessionsFound: countBySource.get('claude-code') ?? 0, warnings: 0 },
    { id: 'codex', displayName: 'Codex CLI', filesScanned: countBySource.get('codex') ?? 0, sessionsFound: countBySource.get('codex') ?? 0, warnings: 0 },
    { id: 'gemini-cli', displayName: 'Gemini CLI', filesScanned: countBySource.get('gemini-cli') ?? 0, sessionsFound: countBySource.get('gemini-cli') ?? 0, warnings: 0 },
    { id: 'opencode', displayName: 'OpenCode', filesScanned: 1, sessionsFound: countBySource.get('opencode') ?? 0, warnings: 0 },
  ];

  return buildWrappedReport({
    sessions,
    adapters,
    warnings: [],
    isDemo: true,
    now: new Date(year, 11, 24, 16, 30, 0),
  });
}
