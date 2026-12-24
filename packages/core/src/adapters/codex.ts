import { homedir } from 'node:os';
import { basename, join } from 'node:path';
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
  extractTextFromContent,
  normalizeProjectIdentity,
  pathExists,
  readJsonlFile,
  toIsoTimestamp,
  walkFiles,
} from './utils.js';

function parseCodexTokenSnapshot(obj: Record<string, unknown>): TokenUsage | null {
  const input = Number(obj.input_tokens ?? obj.prompt_tokens ?? 0) || 0;
  const cached = Number(obj.cached_input_tokens ?? obj.cache_read_input_tokens ?? 0) || 0;
  const output = Number(obj.output_tokens ?? obj.completion_tokens ?? 0) || 0;
  const reasoning = Number(obj.reasoning_output_tokens ?? 0) || 0;
  if (input === 0 && cached === 0 && output === 0 && reasoning === 0) return null;

  // OpenAI reports cached_input_tokens as a subset of input_tokens in Responses API
  const uncachedInput = Math.max(0, input - cached);
  return {
    input: uncachedInput,
    output,
    cacheRead: cached,
    cacheWrite: 0,
    reasoning,
  };
}

export const codexAdapter: Adapter = {
  id: 'codex',
  displayName: 'Codex CLI',

  async discover(options?: DiscoverOptions): Promise<string[]> {
    const home = options?.homeDir ?? homedir();
    const roots = options?.customPaths?.length
      ? options.customPaths
      : [
          process.env.CODEX_HOME ? join(process.env.CODEX_HOME, 'sessions') : '',
          join(home, '.codex', 'sessions'),
        ].filter(Boolean);

    const found = new Set<string>();
    for (const root of roots) {
      if (!(await pathExists(root))) continue;
      const files = await walkFiles(root, (_full, name) => name.endsWith('.jsonl'), 5);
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
            adapter: 'codex',
            file,
            message: `Skipped ${malformedCount} malformed JSONL line(s)`,
          });
        }
        if (rows.length === 0) continue;

        const fallbackTs = new Date().toISOString();
        const turns: NormalizedTurn[] = [];
        const modelSet = new Set<string>();
        let detectedCwd: string | undefined;
        let detectedModel: string | undefined;
        let sessionId = basename(file, '.jsonl');
        let lastCumulativeTotal: TokenUsage | null = null;

        for (let i = 0; i < rows.length; i++) {
          const row = rows[i]!;
          const topType = String(row.type ?? '');
          const ts = toIsoTimestamp(row.timestamp, fallbackTs);
          const payload = (row.payload && typeof row.payload === 'object' ? row.payload : row) as Record<
            string,
            unknown
          >;
          const subType = String(payload.type ?? '');

          if (topType === 'session_meta' || topType === 'metadata') {
            if (typeof payload.cwd === 'string') detectedCwd = payload.cwd;
            if (typeof payload.id === 'string') sessionId = payload.id;
            const model = payload.model ?? payload.model_provider;
            if (typeof model === 'string' && model.trim()) {
              detectedModel = model.trim();
              modelSet.add(detectedModel);
            }
            continue;
          }

          if (topType === 'turn_context') {
            if (typeof payload.cwd === 'string') detectedCwd = payload.cwd;
            if (typeof payload.model === 'string') {
              detectedModel = payload.model;
              modelSet.add(detectedModel);
            }
            continue;
          }

          // Token usage events (prefer per-turn last_token_usage; fallback to delta of total_token_usage)
          if (topType === 'token_count' || subType === 'token_count') {
            const info = (payload.info && typeof payload.info === 'object' ? payload.info : payload) as Record<
              string,
              unknown
            >;
            let turnUsage: TokenUsage | null = null;
            if (info.last_token_usage && typeof info.last_token_usage === 'object') {
              turnUsage = parseCodexTokenSnapshot(info.last_token_usage as Record<string, unknown>);
            } else if (info.total_token_usage && typeof info.total_token_usage === 'object') {
              const cum = parseCodexTokenSnapshot(info.total_token_usage as Record<string, unknown>);
              if (cum) {
                turnUsage = lastCumulativeTotal
                  ? {
                      input: Math.max(0, cum.input - lastCumulativeTotal.input),
                      output: Math.max(0, cum.output - lastCumulativeTotal.output),
                      cacheRead: Math.max(0, cum.cacheRead - lastCumulativeTotal.cacheRead),
                      cacheWrite: 0,
                      reasoning: Math.max(0, (cum.reasoning ?? 0) - (lastCumulativeTotal.reasoning ?? 0)),
                    }
                  : cum;
                lastCumulativeTotal = cum;
              }
            } else {
              turnUsage = parseCodexTokenSnapshot(info);
            }

            if (turnUsage) {
              // Attach usage to the most recent assistant turn, or create a lightweight usage turn
              const lastAssistant = [...turns].reverse().find((t) => t.role === 'assistant');
              if (lastAssistant && !lastAssistant.tokens) {
                lastAssistant.tokens = turnUsage;
              } else {
                turns.push({
                  id: `cx-tok-${i}`,
                  timestamp: ts,
                  role: 'assistant',
                  text: '',
                  model: detectedModel ?? 'codex',
                  tokens: turnUsage,
                  toolCalls: [],
                  codeLanguages: [],
                });
              }
            }
            continue;
          }

          // Messages, response items & tool calls
          if (
            topType === 'response_item' ||
            topType === 'event_msg' ||
            topType === 'message' ||
            topType === 'event' ||
            topType === 'tool_call'
          ) {
            if (subType === 'function_call' || subType === 'custom_tool_call' || topType === 'tool_call') {
              const name = String(payload.name ?? payload.tool ?? 'shell');
              const tc: NormalizedToolCall = buildToolCall(name, payload.arguments ?? payload.input);
              const lastAssistant = [...turns].reverse().find((t) => t.role === 'assistant');
              if (lastAssistant) {
                lastAssistant.toolCalls.push(tc);
              } else {
                turns.push({
                  id: `cx-tc-${i}`,
                  timestamp: ts,
                  role: 'assistant',
                  text: '',
                  model: detectedModel ?? 'codex',
                  toolCalls: [tc],
                  codeLanguages: [],
                });
              }
              continue;
            }

            const role = String(payload.role ?? (subType === 'user_message' ? 'user' : subType === 'agent_message' ? 'assistant' : ''));
            if (role === 'user' || role === 'assistant') {
              const text = extractTextFromContent(payload.content ?? payload.message ?? payload.text);
              if (!text) continue;
              const model = typeof payload.model === 'string' ? payload.model : detectedModel;
              if (model) modelSet.add(model);
              turns.push({
                id: `cx-${role[0]}-${i}`,
                timestamp: ts,
                role,
                text,
                model: role === 'assistant' ? model ?? 'codex' : undefined,
                toolCalls: [],
                codeLanguages: extractCodeFenceLanguages(text),
              });
            }
          }
        }

        if (turns.length === 0) continue;

        const { projectName, projectPathHash } = normalizeProjectIdentity(detectedCwd, 'Codex Workspace');

        sessions.push({
          id: sessionId,
          source: 'codex',
          projectName,
          projectPathHash,
          startedAt: turns[0]!.timestamp,
          endedAt: turns[turns.length - 1]!.timestamp,
          models: modelSet.size > 0 ? [...modelSet] : ['codex'],
          turns,
        });
      } catch (err) {
        warnings.push({
          adapter: 'codex',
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
