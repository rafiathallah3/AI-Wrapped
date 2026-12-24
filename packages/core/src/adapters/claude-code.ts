/* DEV DIARY
 * [24/12/2026 16:30] Claude Code streams assistant chunks as separate JSONL lines sharing the same
 * message.id. Summing raw lines inflates token counts by 3-5x — always dedupe by message.id and keep
 * the highest/final usage snapshot while merging any tool_use blocks across chunks.
 */

import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import type {
  Adapter,
  AdapterParseResult,
  AdapterWarning,
  DiscoverOptions,
  NormalizedSession,
  NormalizedToolCall,
  NormalizedTurn,
  TokenUsage,
} from '../schema.js';
import {
  buildToolCall,
  extractCodeFenceLanguages,
  normalizeProjectIdentity,
  pathExists,
  readJsonlFile,
  toIsoTimestamp,
  walkFiles,
} from './utils.js';

function decodeClaudeProjectFolder(folderName: string): string {
  // e.g., "-Users-alice-code-my-app" -> try to grab trailing meaningful project token
  const trimmed = folderName.replace(/^-+/, '');
  const parts = trimmed.split('-').filter(Boolean);
  if (parts.length === 0) return 'Claude Project';
  return parts[parts.length - 1] ?? trimmed;
}

function extractUserTextSkippingToolResults(content: unknown): string {
  if (typeof content === 'string') return content.trim();
  if (!Array.isArray(content)) return '';
  const textParts: string[] = [];
  for (const block of content) {
    if (typeof block === 'string') {
      textParts.push(block);
    } else if (block && typeof block === 'object') {
      const obj = block as Record<string, unknown>;
      // Skip automatic tool_result echoes — those aren't human prompts
      if (obj.type === 'tool_result') continue;
      if (obj.type === 'text' && typeof obj.text === 'string') {
        textParts.push(obj.text);
      }
    }
  }
  return textParts.join('\n').trim();
}

function extractAssistantParts(content: unknown): {
  text: string;
  toolCalls: NormalizedToolCall[];
} {
  if (typeof content === 'string') {
    return { text: content, toolCalls: [] };
  }
  if (!Array.isArray(content)) return { text: '', toolCalls: [] };

  const textParts: string[] = [];
  const toolCalls: NormalizedToolCall[] = [];

  for (const block of content) {
    if (!block || typeof block !== 'object') continue;
    const obj = block as Record<string, unknown>;
    if (obj.type === 'text' && typeof obj.text === 'string') {
      textParts.push(obj.text);
    } else if (obj.type === 'tool_use' && typeof obj.name === 'string') {
      toolCalls.push(buildToolCall(obj.name, obj.input));
    }
  }

  return { text: textParts.join('\n').trim(), toolCalls };
}

export const claudeCodeAdapter: Adapter = {
  id: 'claude-code',
  displayName: 'Claude Code',

  async discover(options?: DiscoverOptions): Promise<string[]> {
    const home = options?.homeDir ?? homedir();
    const roots = options?.customPaths?.length
      ? options.customPaths
      : [
          process.env.CLAUDE_CONFIG_DIR ? join(process.env.CLAUDE_CONFIG_DIR, 'projects') : '',
          join(home, '.claude', 'projects'),
        ].filter(Boolean);

    const found = new Set<string>();
    for (const root of roots) {
      if (!(await pathExists(root))) continue;
      const files = await walkFiles(
        root,
        (full, name) => name.endsWith('.jsonl') && !full.includes('/tool-results/'),
        4,
      );
      for (const f of files) found.add(f);
    }
    return [...found].sort();
  },

  async parse(files: string[]): Promise<AdapterParseResult> {
    const sessions: NormalizedSession[] = [];
    const warnings: AdapterWarning[] = [];

    for (const file of files) {
      try {
        const { rows, malformedCount } = await readJsonlFile(file);
        if (malformedCount > 0) {
          warnings.push({
            adapter: 'claude-code',
            file,
            message: `Skipped ${malformedCount} malformed JSONL line(s)`,
          });
        }
        if (rows.length === 0) continue;

        const fallbackTs = new Date().toISOString();
        const orderedTurns: NormalizedTurn[] = [];
        const assistantIndexByMsgId = new Map<string, number>();
        const modelSet = new Set<string>();
        let detectedCwd: string | undefined;
        let detectedSessionId: string | undefined;

        for (let i = 0; i < rows.length; i++) {
          const row = rows[i]!;
          if (!detectedCwd && typeof row.cwd === 'string' && row.cwd.trim()) {
            detectedCwd = row.cwd.trim();
          }
          if (!detectedSessionId && typeof row.sessionId === 'string' && row.sessionId.trim()) {
            detectedSessionId = row.sessionId.trim();
          }

          const rowType = String(row.type ?? '');
          const ts = toIsoTimestamp(row.timestamp, fallbackTs);
          const msg = (row.message && typeof row.message === 'object' ? row.message : null) as
            | Record<string, unknown>
            | null;

          if (rowType === 'user' && msg) {
            if (row.isMeta === true) continue;
            const text = extractUserTextSkippingToolResults(msg.content);
            if (!text) continue;
            orderedTurns.push({
              id: String(row.uuid ?? `cc-u-${i}`),
              timestamp: ts,
              role: 'user',
              text,
              toolCalls: [],
              codeLanguages: extractCodeFenceLanguages(text),
            });
          } else if (rowType === 'assistant' && msg) {
            const msgId = String(msg.id ?? row.uuid ?? `cc-a-${i}`);
            const model = typeof msg.model === 'string' ? msg.model : undefined;
            if (model && model !== '<synthetic>') modelSet.add(model);

            const { text, toolCalls } = extractAssistantParts(msg.content);
            const usageObj = (msg.usage && typeof msg.usage === 'object' ? msg.usage : null) as
              | Record<string, unknown>
              | null;

            const tokens: TokenUsage | undefined = usageObj
              ? {
                  input: Number(usageObj.input_tokens ?? 0) || 0,
                  output: Number(usageObj.output_tokens ?? 0) || 0,
                  cacheRead: Number(usageObj.cache_read_input_tokens ?? 0) || 0,
                  cacheWrite: Number(usageObj.cache_creation_input_tokens ?? 0) || 0,
                }
              : undefined;

            const existingIdx = assistantIndexByMsgId.get(msgId);
            if (existingIdx !== undefined) {
              // Merge streaming rewrite into the existing message turn without double-counting tokens
              const prev = orderedTurns[existingIdx]!;
              if (text.length > prev.text.length) {
                prev.text = text;
                prev.codeLanguages = extractCodeFenceLanguages(text);
              }
              if (toolCalls.length > 0) {
                const seen = new Set(prev.toolCalls.map((t) => `${t.name}:${t.filePath ?? ''}`));
                for (const tc of toolCalls) {
                  const key = `${tc.name}:${tc.filePath ?? ''}`;
                  if (!seen.has(key)) {
                    prev.toolCalls.push(tc);
                    seen.add(key);
                  }
                }
              }
              if (tokens) {
                const prevTok = prev.tokens;
                if (
                  !prevTok ||
                  tokens.output >= prevTok.output ||
                  tokens.input + tokens.cacheRead > prevTok.input + prevTok.cacheRead
                ) {
                  prev.tokens = tokens;
                }
              }
              prev.timestamp = ts;
            } else {
              assistantIndexByMsgId.set(msgId, orderedTurns.length);
              orderedTurns.push({
                id: msgId,
                timestamp: ts,
                role: 'assistant',
                text,
                model: model === '<synthetic>' ? undefined : model,
                tokens,
                toolCalls,
                codeLanguages: extractCodeFenceLanguages(text),
              });
            }
          }
        }

        if (orderedTurns.length === 0) continue;

        const parentFolder = basename(dirname(file));
        const projectIdentity = detectedCwd
          ? normalizeProjectIdentity(detectedCwd, 'Claude Project')
          : normalizeProjectIdentity(decodeClaudeProjectFolder(parentFolder), 'Claude Project');

        sessions.push({
          id: detectedSessionId ?? basename(file, '.jsonl'),
          source: 'claude-code',
          projectName: projectIdentity.projectName,
          projectPathHash: projectIdentity.projectPathHash,
          startedAt: orderedTurns[0]!.timestamp,
          endedAt: orderedTurns[orderedTurns.length - 1]!.timestamp,
          models: [...modelSet],
          turns: orderedTurns,
        });
      } catch (err) {
        warnings.push({
          adapter: 'claude-code',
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
