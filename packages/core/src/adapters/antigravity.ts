/* DEV DIARY
 * [24/12/2026 16:30] Antigravity wraps every user prompt in <USER_REQUEST>...</USER_REQUEST>
 * followed by massive <ADDITIONAL_METADATA> blocks. Stripping everything outside that tag keeps
 * politeness/tone analysis and Prompt Hall of Fame honest instead of grading system boilerplate.
 * [24/12/2026 16:59] Real-history audit caught 3 bugs: (1) ~/.gemini/antigravity-ide/brain was missed,
 * (2) truncated long prompts lacked </USER_REQUEST> so raw XML leaked into Hall of Fame, and
 * (3) zero-prompt subagent/swarm sessions hijacked Longest Debugging Spiral. All fixed here.
 */

import { stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, join, sep } from 'node:path';
import type {
  Adapter,
  AdapterParseResult,
  AdapterWarning,
  DiscoverOptions,
  NormalizedSession,
  NormalizedToolCall,
  NormalizedTurn,
} from '../schema.js';
import {
  buildToolCall,
  estimateTokensFromText,
  extractCodeFenceLanguages,
  isSystemOrNonProjectName,
  normalizeProjectIdentity,
  pathExists,
  readJsonlFile,
  toIsoTimestamp,
  walkFiles,
} from './utils.js';

export function extractAntigravityUserPrompt(raw: string): string {
  if (!raw) return '';

  // 1. Happy path: complete <USER_REQUEST>...</USER_REQUEST>
  const complete = raw.match(/<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/i);
  if (complete && complete[1]) {
    return complete[1].replace(/<truncated\s+\d+\s+bytes>/gi, '').trim();
  }

  // 2. Truncated path: opening <USER_REQUEST> exists but </USER_REQUEST> was cut off by transcript.jsonl
  let cleaned = raw;
  const openIdx = cleaned.search(/<USER_REQUEST>/i);
  if (openIdx !== -1) {
    cleaned = cleaned.slice(openIdx + '<USER_REQUEST>'.length);
  }

  // Cut cleanly before any appended metadata, system injections, or truncation markers
  const cutMarkers = [
    '</USER_REQUEST>',
    '<ADDITIONAL_METADATA>',
    '<USER_SETTINGS_CHANGE>',
    '<SYSTEM_MESSAGE>',
    '<truncated ',
  ];
  for (const marker of cutMarkers) {
    const idx = cleaned.indexOf(marker);
    if (idx !== -1) {
      cleaned = cleaned.slice(0, idx);
    }
  }

  return cleaned.trim();
}

function extractProjectRootFromFilePath(filePath: string): string | undefined {
  const normalized = filePath.replace(/\\/g, '/');

  // Ignore internal tool/brain/temp/download/system paths outright
  if (
    normalized.includes('/.gemini/') ||
    normalized.includes('/.cache/') ||
    normalized.startsWith('/tmp/') ||
    normalized.startsWith('/etc/') ||
    normalized.startsWith('/usr/') ||
    normalized.startsWith('/var/') ||
    normalized.includes('/Downloads/')
  ) {
    return undefined;
  }

  // 1. Named workspace roots like /Projects/<repo>/..., /code/<repo>/...
  const workspaceMarkers = ['/Projects/', '/projects/', '/code/', '/Code/', '/repos/', '/dev/', '/workspace/'];
  for (const marker of workspaceMarkers) {
    const idx = normalized.indexOf(marker);
    if (idx !== -1) {
      const rest = normalized.slice(idx + marker.length);
      const firstSeg = rest.split('/')[0];
      if (firstSeg && !isSystemOrNonProjectName(firstSeg, normalized)) {
        return normalized.slice(0, idx + marker.length) + firstSeg;
      }
    }
  }

  // 2. Named dotfile apps under ~/.config/<app>/ (e.g. hypr, quickshell, yazi, nvim)
  const configIdx = normalized.indexOf('/.config/');
  if (configIdx !== -1) {
    const rest = normalized.slice(configIdx + '/.config/'.length);
    const appSeg = rest.split('/')[0];
    if (appSeg && !isSystemOrNonProjectName(appSeg, normalized)) {
      return normalized.slice(0, configIdx + '/.config/'.length) + appSeg;
    }
  }

  // 3. Fallback: parent directory (only if it looks like a real project dir, never home/OS/filename)
  const parent = dirname(normalized);
  if (!parent || parent === '.' || parent === sep) return undefined;
  const parentBase = basename(parent);
  if (isSystemOrNonProjectName(parentBase, parent)) return undefined;
  return parent;
}

function inferProjectPathFromAntigravityRows(rows: Array<Record<string, unknown>>): string | undefined {
  const dirCounts = new Map<string, number>();

  for (const row of rows) {
    const toolCalls = Array.isArray(row.tool_calls) ? row.tool_calls : [];
    for (const tc of toolCalls) {
      if (!tc || typeof tc !== 'object') continue;
      const obj = tc as Record<string, unknown>;
      const built = buildToolCall(String(obj.name ?? ''), obj.args);
      if (!built.filePath) continue;

      const projectRoot = extractProjectRootFromFilePath(built.filePath);
      if (projectRoot) {
        dirCounts.set(projectRoot, (dirCounts.get(projectRoot) ?? 0) + 1);
      }
    }
  }

  let bestDir: string | undefined;
  let bestCount = 0;
  for (const [dir, count] of dirCounts) {
    if (count > bestCount) {
      bestDir = dir;
      bestCount = count;
    }
  }
  if (bestDir) return bestDir;

  // Fallback: inspect SYSTEM_MESSAGE startup snapshot for "Workspace: /path/..."
  for (const row of rows) {
    if (row.type === 'SYSTEM_MESSAGE' && typeof row.content === 'string') {
      const m = row.content.match(/Workspace:\s*([^\r\n]+)/);
      if (m && m[1]) {
        const ws = m[1].trim();
        const wsBase = basename(ws);
        if (!isSystemOrNonProjectName(wsBase, ws)) return ws;
      }
    }
  }
  return undefined;
}

function extractConversationUuid(filePath: string): string | null {
  const pathParts = filePath.replace(/\\/g, '/').split('/');
  const brainIdx = pathParts.lastIndexOf('brain');
  return brainIdx !== -1 && pathParts[brainIdx + 1] ? pathParts[brainIdx + 1]! : null;
}

export const antigravityAdapter: Adapter = {
  id: 'antigravity',
  displayName: 'Antigravity',

  async discover(options?: DiscoverOptions): Promise<string[]> {
    const home = options?.homeDir ?? homedir();
    const roots = options?.customPaths?.length
      ? options.customPaths
      : [
          process.env.ANTIGRAVITY_HOME ? join(process.env.ANTIGRAVITY_HOME, 'brain') : '',
          join(home, '.gemini', 'antigravity-cli', 'brain'),
          join(home, '.gemini', 'antigravity-ide', 'brain'),
          join(home, '.gemini', 'antigravity', 'brain'),
        ].filter(Boolean);

    const bySessionId = new Map<string, { file: string; mtimeMs: number }>();

    for (const root of roots) {
      if (!(await pathExists(root))) continue;
      const files = await walkFiles(
        root,
        (full, name) => name === 'transcript.jsonl' && full.includes('.system_generated'),
        5,
      );
      for (const f of files) {
        const uuid = extractConversationUuid(f) ?? f;
        let mtimeMs = 0;
        try {
          mtimeMs = (await stat(f)).mtimeMs;
        } catch {
          mtimeMs = 0;
        }
        const existing = bySessionId.get(uuid);
        if (!existing || mtimeMs >= existing.mtimeMs) {
          bySessionId.set(uuid, { file: f, mtimeMs });
        }
      }
    }

    return [...bySessionId.values()].map((v) => v.file).sort();
  },

  async parse(files: string[]): Promise<AdapterParseResult> {
    const sessions: NormalizedSession[] = [];
    const warnings: AdapterWarning[] = [];

    for (const file of files) {
      try {
        const { rows, malformedCount } = await readJsonlFile(file);
        if (malformedCount > 0) {
          warnings.push({
            adapter: 'antigravity',
            file,
            message: `Skipped ${malformedCount} malformed JSONL line(s)`,
          });
        }
        if (rows.length === 0) continue;

        const turns: NormalizedTurn[] = [];
        const modelSet = new Set<string>();
        const fallbackTs = new Date().toISOString();
        let humanPromptCount = 0;

        for (let i = 0; i < rows.length; i++) {
          const row = rows[i]!;
          const type = String(row.type ?? '');
          const source = String(row.source ?? '');
          const ts = toIsoTimestamp(row.created_at, fallbackTs);

          if (type === 'USER_INPUT' || source === 'USER_EXPLICIT') {
            const rawContent = typeof row.content === 'string' ? row.content : '';
            const text = extractAntigravityUserPrompt(rawContent);
            if (!text) continue;
            humanPromptCount += 1;
            turns.push({
              id: `ag-u-${row.step_index ?? i}`,
              timestamp: ts,
              role: 'user',
              text,
              toolCalls: [],
              codeLanguages: extractCodeFenceLanguages(text),
            });
          } else if (
            type === 'PLANNER_RESPONSE' ||
            (source === 'MODEL' && (row.model || row.input_tokens !== undefined))
          ) {
            const content = typeof row.content === 'string' ? row.content : '';
            const model = typeof row.model === 'string' ? row.model : undefined;
            if (model) modelSet.add(model);

            const toolCalls: NormalizedToolCall[] = [];
            if (Array.isArray(row.tool_calls)) {
              for (const tc of row.tool_calls) {
                if (tc && typeof tc === 'object') {
                  const obj = tc as Record<string, unknown>;
                  if (typeof obj.name === 'string') {
                    toolCalls.push(buildToolCall(obj.name, obj.args));
                  }
                }
              }
            }

            const input = Number(row.input_tokens ?? 0) || 0;
            const cacheRead = Number(row.cache_read_tokens ?? 0) || 0;
            const cacheWrite = Number(row.cache_write_tokens ?? 0) || 0;
            const output = Number(row.output_tokens ?? 0) || 0;
            const hasExactTokens = input + cacheRead + cacheWrite + output > 0;
            const estimatedOut = !hasExactTokens && content.length > 0 ? estimateTokensFromText(content) : 0;

            turns.push({
              id: `ag-a-${row.step_index ?? i}`,
              timestamp: ts,
              role: 'assistant',
              text: content,
              model,
              tokens: hasExactTokens
                ? { input, output, cacheRead, cacheWrite }
                : estimatedOut > 0
                  ? { input: 0, output: estimatedOut, cacheRead: 0, cacheWrite: 0, estimated: true }
                  : undefined,
              toolCalls,
              codeLanguages: extractCodeFenceLanguages(content),
            });
          }
        }

        if (turns.length === 0) continue;

        const sessionId = extractConversationUuid(file) ?? `antigravity-${sessions.length + 1}`;
        const rawProjectPath = inferProjectPathFromAntigravityRows(rows);
        const { projectName, projectPathHash, isAdhocProject } = normalizeProjectIdentity(
          rawProjectPath,
          'General & Ad-hoc',
        );

        sessions.push({
          id: sessionId,
          source: 'antigravity',
          projectName,
          projectPathHash,
          isAdhocProject,
          isSubagent: humanPromptCount === 0,
          startedAt: turns[0]!.timestamp,
          endedAt: turns[turns.length - 1]!.timestamp,
          models: [...modelSet],
          turns,
        });
      } catch (err) {
        warnings.push({
          adapter: 'antigravity',
          file,
          message: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return {
      sessions,
      filesScanned: files.length,
      warnings,
    };
  },
};
