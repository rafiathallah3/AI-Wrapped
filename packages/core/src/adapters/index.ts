import type {
  Adapter,
  AdapterSummary,
  AdapterWarning,
  AgentSource,
  DiscoverOptions,
  NormalizedSession,
} from '../schema.js';
import { antigravityAdapter } from './antigravity.js';
import { claudeCodeAdapter } from './claude-code.js';
import { codexAdapter } from './codex.js';
import { geminiCliAdapter } from './gemini-cli.js';
import { opencodeAdapter } from './opencode.js';

export { antigravityAdapter } from './antigravity.js';
export { claudeCodeAdapter } from './claude-code.js';
export { codexAdapter } from './codex.js';
export { geminiCliAdapter } from './gemini-cli.js';
export { opencodeAdapter } from './opencode.js';
export { getAgentDisplayName } from './utils.js';

export const DEFAULT_ADAPTERS: Adapter[] = [
  antigravityAdapter,
  claudeCodeAdapter,
  codexAdapter,
  geminiCliAdapter,
  opencodeAdapter,
];

export interface ScanOptions {
  adapters?: Adapter[];
  includeIds?: AgentSource[];
  customPathsByAdapter?: Record<string, string[]>;
  homeDir?: string;
}

export interface ScanResult {
  sessions: NormalizedSession[];
  summaries: AdapterSummary[];
  warnings: AdapterWarning[];
}

export async function scanAllAdapters(options: ScanOptions = {}): Promise<ScanResult> {
  const pool = options.adapters ?? DEFAULT_ADAPTERS;
  const selected = options.includeIds?.length
    ? pool.filter((a) => options.includeIds!.includes(a.id))
    : pool;

  const sessions: NormalizedSession[] = [];
  const summaries: AdapterSummary[] = [];
  const warnings: AdapterWarning[] = [];

  await Promise.all(
    selected.map(async (adapter) => {
      try {
        const discoverOpts: DiscoverOptions = {
          homeDir: options.homeDir,
          customPaths: options.customPathsByAdapter?.[adapter.id],
        };
        const files = await adapter.discover(discoverOpts);
        const result = files.length > 0 ? await adapter.parse(files) : { sessions: [], filesScanned: 0, warnings: [] };
        sessions.push(...result.sessions);
        warnings.push(...result.warnings);
        summaries.push({
          id: adapter.id,
          displayName: adapter.displayName,
          filesScanned: result.filesScanned,
          sessionsFound: result.sessions.length,
          warnings: result.warnings.length,
        });
      } catch (err) {
        warnings.push({
          adapter: adapter.id,
          message: err instanceof Error ? err.message : String(err),
        });
        summaries.push({
          id: adapter.id,
          displayName: adapter.displayName,
          filesScanned: 0,
          sessionsFound: 0,
          warnings: 1,
        });
      }
    }),
  );

  // Preserve consistent adapter display ordering
  const order = new Map(selected.map((a, i) => [a.id, i]));
  summaries.sort((a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99));
  sessions.sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));

  return { sessions, summaries, warnings };
}
