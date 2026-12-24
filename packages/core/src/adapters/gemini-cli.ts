import { readFile } from 'node:fs/promises';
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
  estimateTokensFromText,
  extractCodeFenceLanguages,
  extractTextFromContent,
  normalizeProjectIdentity,
  pathExists,
  readJsonlFile,
  toIsoTimestamp,
  walkFiles,
} from './utils.js';

function parseGeminiUsage(raw: unknown): TokenUsage | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const input = Number(obj.input ?? obj.inputTokens ?? obj.promptTokenCount ?? 0) || 0;
  const output = Number(obj.output ?? obj.outputTokens ?? obj.candidatesTokenCount ?? 0) || 0;
  const cacheRead = Number(obj.cached ?? obj.cachedTokens ?? obj.cachedContentTokenCount ?? 0) || 0;
  const reasoning = Number(obj.thoughts ?? obj.thoughtsTokenCount ?? 0) || 0;
  if (input === 0 && output === 0 && cacheRead === 0 && reasoning === 0) return undefined;
  return {
    input: Math.max(0, input - cacheRead),
    output,
    cacheRead,
    cacheWrite: 0,
    reasoning,
  };
}

function parseGeminiMessageRow(
  row: Record<string, unknown>,
  idx: number,
  fallbackTs: string,
  modelSet: Set<string>,
): NormalizedTurn | null {
  const rawRole = String(row.role ?? row.type ?? '').toLowerCase();
  const isUser = rawRole === 'user';
  const isAssistant = rawRole === 'assistant' || rawRole === 'gemini' || rawRole === 'model';

  const ts = toIsoTimestamp(row.timestamp ?? row.createdAt, fallbackTs);

  if (rawRole === 'tool_use' || rawRole === 'tool_execution') {
    const toolName = String(row.toolName ?? row.name ?? 'tool');
    return {
      id: String(row.id ?? `gc-tc-${idx}`),
      timestamp: ts,
      role: 'assistant',
      text: '',
      toolCalls: [buildToolCall(toolName, row.input ?? row.args)],
      codeLanguages: [],
    };
  }

  if (!isUser && !isAssistant) return null;

  const text = extractTextFromContent(row.content ?? row.parts ?? row.text);
  const model = typeof row.model === 'string' ? row.model : undefined;
  if (model) modelSet.add(model);

  const toolCalls: NormalizedToolCall[] = [];
  if (Array.isArray(row.toolCalls)) {
    for (const tc of row.toolCalls) {
      if (tc && typeof tc === 'object') {
        const obj = tc as Record<string, unknown>;
        if (typeof obj.name === 'string') {
          toolCalls.push(buildToolCall(obj.name, obj.args ?? obj.input));
        }
      }
    }
  }

  let tokens = parseGeminiUsage(row.tokens ?? row.usage ?? row.usageMetadata);
  if (isAssistant && !tokens && text.length > 0) {
    tokens = {
      input: 0,
      output: estimateTokensFromText(text),
      cacheRead: 0,
      cacheWrite: 0,
      estimated: true,
    };
  }

  return {
    id: String(row.id ?? `gc-${isUser ? 'u' : 'a'}-${idx}`),
    timestamp: ts,
    role: isUser ? 'user' : 'assistant',
    text,
    model: isAssistant ? model ?? 'gemini-cli' : undefined,
    tokens,
    toolCalls,
    codeLanguages: extractCodeFenceLanguages(text),
  };
}

export const geminiCliAdapter: Adapter = {
  id: 'gemini-cli',
  displayName: 'Gemini CLI',

  async discover(options?: DiscoverOptions): Promise<string[]> {
    const home = options?.homeDir ?? homedir();
    const roots = options?.customPaths?.length
      ? options.customPaths
      : [
          process.env.GEMINI_CLI_HOME ? join(process.env.GEMINI_CLI_HOME, 'tmp') : '',
          join(home, '.gemini', 'tmp'),
        ].filter(Boolean);

    const found = new Set<string>();
    for (const root of roots) {
      if (!(await pathExists(root))) continue;
      const files = await walkFiles(
        root,
        (full, name) =>
          full.includes(`${join('', 'chats')}`) &&
          name.startsWith('session-') &&
          (name.endsWith('.jsonl') || name.endsWith('.json')),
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
        const fallbackTs = new Date().toISOString();
        const turns: NormalizedTurn[] = [];
        const modelSet = new Set<string>();
        let sessionId = basename(file).replace(/\.(jsonl|json)$/, '');
        let projectHashHint: string | undefined;
        let projectPathHint: string | undefined;

        if (file.endsWith('.jsonl')) {
          const { rows, malformedCount } = await readJsonlFile(file);
          if (malformedCount > 0) {
            warnings.push({
              adapter: 'gemini-cli',
              file,
              message: `Skipped ${malformedCount} malformed JSONL line(s)`,
            });
          }
          for (let i = 0; i < rows.length; i++) {
            const row = rows[i]!;
            if (i === 0 && (row.sessionId || row.projectHash) && !row.role && !row.content) {
              if (typeof row.sessionId === 'string') sessionId = row.sessionId;
              if (typeof row.projectHash === 'string') projectHashHint = row.projectHash;
              if (typeof row.cwd === 'string') projectPathHint = row.cwd;
              continue;
            }
            const turn = parseGeminiMessageRow(row, i, fallbackTs, modelSet);
            if (turn) turns.push(turn);
          }
        } else {
          // Legacy <=v0.38 monolithic session-*.json
          const raw = JSON.parse(await readFile(file, 'utf8')) as Record<string, unknown>;
          if (typeof raw.sessionId === 'string') sessionId = raw.sessionId;
          if (typeof raw.projectHash === 'string') projectHashHint = raw.projectHash;
          if (typeof raw.cwd === 'string') projectPathHint = raw.cwd;
          const messages = Array.isArray(raw.messages) ? raw.messages : [];
          for (let i = 0; i < messages.length; i++) {
            const msg = messages[i];
            if (msg && typeof msg === 'object') {
              const turn = parseGeminiMessageRow(msg as Record<string, unknown>, i, fallbackTs, modelSet);
              if (turn) turns.push(turn);
            }
          }
        }

        if (turns.length === 0) continue;

        // Try reading optional .project_root hint next to chats/ directory
        if (!projectPathHint) {
          const projectDir = dirname(dirname(file));
          const rootFile = join(projectDir, '.project_root');
          if (await pathExists(rootFile)) {
            try {
              const content = (await readFile(rootFile, 'utf8')).trim();
              if (content) projectPathHint = content;
            } catch {
              // ignore unreadable hint
            }
          }
        }

        const hashDirName = projectHashHint ?? basename(dirname(dirname(file)));
        const fallbackName = hashDirName ? `gemini-${hashDirName.slice(0, 8)}` : 'Gemini Project';
        const { projectName, projectPathHash } = normalizeProjectIdentity(projectPathHint, fallbackName);

        sessions.push({
          id: sessionId,
          source: 'gemini-cli',
          projectName,
          projectPathHash,
          startedAt: turns[0]!.timestamp,
          endedAt: turns[turns.length - 1]!.timestamp,
          models: modelSet.size > 0 ? [...modelSet] : ['gemini-cli'],
          turns,
        });
      } catch (err) {
        warnings.push({
          adapter: 'gemini-cli',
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
