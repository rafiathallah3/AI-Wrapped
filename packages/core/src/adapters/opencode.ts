/* DEV DIARY
 * [24/12/2026 16:31] OpenCode moved from flat JSON to opencode.db SQLite in v1.2+.
 * Using Node's native node:sqlite first (zero native C++ deps on Node 22.5+/26) with a read-only
 * sql.js WASM fallback for Node 20-21 so npx ai-wrapped never fails on node-gyp.
 */

import { readFile } from 'node:fs/promises';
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
  toIsoTimestamp,
  walkFiles,
} from './utils.js';

interface SqliteQueryRow {
  [col: string]: unknown;
}

async function querySqliteReadOnly(
  dbPath: string,
  queries: (exec: (sql: string) => SqliteQueryRow[]) => void,
): Promise<void> {
  // 1. Prefer Node 22.5+ built-in node:sqlite (readOnly, zero native addon build)
  try {
    const modName = 'node:sqlite';
    const sqlite = (await import(modName)) as {
      DatabaseSync: new (path: string, opts?: { readOnly?: boolean }) => {
        prepare(sql: string): { all(): SqliteQueryRow[] };
        close(): void;
      };
    };
    const db = new sqlite.DatabaseSync(dbPath, { readOnly: true });
    try {
      queries((sql) => db.prepare(sql).all());
    } finally {
      db.close();
    }
    return;
  } catch {
    // Fall through to pure-WASM sql.js for Node 20–21
  }

  const initSqlJs = (await import('sql.js')).default;
  const SQL = await initSqlJs();
  const buffer = await readFile(dbPath);
  const db = new SQL.Database(new Uint8Array(buffer));
  try {
    queries((sql) => {
      const result = db.exec(sql);
      if (!result[0]) return [];
      const { columns, values } = result[0];
      return values.map((row) => {
        const obj: SqliteQueryRow = {};
        for (let i = 0; i < columns.length; i++) {
          obj[columns[i]!] = row[i];
        }
        return obj;
      });
    });
  } finally {
    db.close();
  }
}

function safeJsonParse(value: unknown): Record<string, unknown> | null {
  if (!value) return null;
  if (typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>;
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  }
  return null;
}

function parseOpenCodeTokens(raw: unknown): TokenUsage | undefined {
  const obj = safeJsonParse(raw);
  if (!obj) return undefined;
  const cacheObj = safeJsonParse(obj.cache);
  const input = Number(obj.input ?? obj.inputTokens ?? 0) || 0;
  const output = Number(obj.output ?? obj.outputTokens ?? 0) || 0;
  const reasoning = Number(obj.reasoning ?? 0) || 0;
  const cacheRead = Number(cacheObj?.read ?? obj.cacheRead ?? 0) || 0;
  const cacheWrite = Number(cacheObj?.write ?? obj.cacheWrite ?? 0) || 0;
  if (input === 0 && output === 0 && cacheRead === 0 && cacheWrite === 0 && reasoning === 0) {
    return undefined;
  }
  return { input, output, cacheRead, cacheWrite, reasoning };
}

function parseOpenCodeModel(raw: unknown): string | undefined {
  if (typeof raw === 'string' && !raw.trim().startsWith('{')) {
    return raw.trim() || undefined;
  }
  const obj = safeJsonParse(raw);
  if (!obj) return undefined;
  const modelId = typeof obj.modelID === 'string' ? obj.modelID : typeof obj.model === 'string' ? obj.model : undefined;
  const providerId = typeof obj.providerID === 'string' ? obj.providerID : undefined;
  if (modelId && providerId) return `${providerId}/${modelId}`;
  return modelId;
}

async function parseOpenCodeSqlite(dbPath: string): Promise<NormalizedSession[]> {
  const sessions: NormalizedSession[] = [];
  const fallbackTs = new Date().toISOString();

  await querySqliteReadOnly(dbPath, (exec) => {
    const tables = new Set(
      exec(`SELECT name FROM sqlite_master WHERE type='table'`).map((r) => String(r.name ?? '')),
    );
    if (!tables.has('session') || !tables.has('message')) return;

    const sessionRows = exec(`SELECT * FROM session`);
    const messageRows = exec(`SELECT * FROM message`);
    const partRows = tables.has('part') ? exec(`SELECT * FROM part`) : [];

    // Group parts by message_id / messageID
    const partsByMessage = new Map<string, SqliteQueryRow[]>();
    for (const part of partRows) {
      const msgId = String(part.message_id ?? part.messageID ?? '');
      if (!msgId) continue;
      const list = partsByMessage.get(msgId) ?? [];
      list.push(part);
      partsByMessage.set(msgId, list);
    }

    // Group messages by session_id / sessionID
    const msgsBySession = new Map<string, SqliteQueryRow[]>();
    for (const msg of messageRows) {
      const sessId = String(msg.session_id ?? msg.sessionID ?? '');
      if (!sessId) continue;
      const list = msgsBySession.get(sessId) ?? [];
      list.push(msg);
      msgsBySession.set(sessId, list);
    }

    for (const sRow of sessionRows) {
      const id = String(sRow.id ?? '');
      if (!id) continue;
      const rawMsgs = msgsBySession.get(id) ?? [];
      if (rawMsgs.length === 0) continue;

      const modelSet = new Set<string>();
      const sessionModel = parseOpenCodeModel(sRow.model);
      if (sessionModel) modelSet.add(sessionModel);

      const turns: NormalizedTurn[] = [];
      for (let i = 0; i < rawMsgs.length; i++) {
        const m = rawMsgs[i]!;
        const data = safeJsonParse(m.data) ?? m;
        const roleRaw = String(data.role ?? m.role ?? '').toLowerCase();
        if (roleRaw !== 'user' && roleRaw !== 'assistant') continue;

        const msgId = String(m.id ?? `oc-${i}`);
        const msgTs = toIsoTimestamp(
          data.timestamp ?? m.time_created ?? m.created_at ?? sRow.time_created ?? sRow.created_at,
          fallbackTs,
        );
        const model = parseOpenCodeModel(data.model ?? m.model) ?? sessionModel;
        if (model && roleRaw === 'assistant') modelSet.add(model);

        const tokens = parseOpenCodeTokens(data.tokens ?? m.tokens);

        // Extract text & tool calls from parts table (or inline message content)
        const textChunks: string[] = [];
        const toolCalls: NormalizedToolCall[] = [];
        const parts = partsByMessage.get(msgId) ?? [];

        if (parts.length > 0) {
          for (const p of parts) {
            const pData = safeJsonParse(p.data) ?? p;
            const pType = String(pData.type ?? p.type ?? '');
            if (pType === 'text' || (!pType && typeof pData.text === 'string')) {
              const t = extractTextFromContent(pData.text ?? pData.content);
              if (t) textChunks.push(t);
            } else if (pType === 'tool' || pType === 'tool_use' || pType === 'tool-invocation') {
              const name = String(pData.tool ?? pData.name ?? 'tool');
              const state = safeJsonParse(pData.state);
              toolCalls.push(buildToolCall(name, state?.input ?? pData.input ?? pData.args));
            }
          }
        } else {
          const inlineText = extractTextFromContent(data.content ?? data.text ?? m.content);
          if (inlineText) textChunks.push(inlineText);
        }

        const text = textChunks.join('\n').trim();
        turns.push({
          id: msgId,
          timestamp: msgTs,
          role: roleRaw,
          text,
          model: roleRaw === 'assistant' ? model : undefined,
          tokens,
          toolCalls,
          codeLanguages: extractCodeFenceLanguages(text),
        });
      }

      if (turns.length === 0) continue;
      turns.sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));

      const projectHint = String(sRow.directory ?? sRow.project ?? sRow.cwd ?? sRow.title ?? '');
      const { projectName, projectPathHash } = normalizeProjectIdentity(projectHint, 'OpenCode Project');

      sessions.push({
        id,
        source: 'opencode',
        projectName,
        projectPathHash,
        startedAt: turns[0]!.timestamp,
        endedAt: turns[turns.length - 1]!.timestamp,
        models: [...modelSet],
        turns,
      });
    }
  });

  return sessions;
}

async function parseOpenCodeLegacyJson(filePath: string): Promise<NormalizedSession | null> {
  const raw = JSON.parse(await readFile(filePath, 'utf8')) as Record<string, unknown>;
  const messages = Array.isArray(raw.messages) ? raw.messages : [];
  if (messages.length === 0) return null;

  const fallbackTs = toIsoTimestamp(raw.createdAt ?? raw.created_at, new Date().toISOString());
  const modelSet = new Set<string>();
  const turns: NormalizedTurn[] = [];

  for (let i = 0; i < messages.length; i++) {
    const m = messages[i];
    if (!m || typeof m !== 'object') continue;
    const obj = m as Record<string, unknown>;
    const role = String(obj.role ?? '').toLowerCase();
    if (role !== 'user' && role !== 'assistant') continue;
    const text = extractTextFromContent(obj.content ?? obj.parts ?? obj.text);
    const model = parseOpenCodeModel(obj.model);
    if (model && role === 'assistant') modelSet.add(model);
    turns.push({
      id: String(obj.id ?? `oc-leg-${i}`),
      timestamp: toIsoTimestamp(obj.timestamp ?? obj.createdAt, fallbackTs),
      role,
      text,
      model: role === 'assistant' ? model : undefined,
      tokens: parseOpenCodeTokens(obj.tokens),
      toolCalls: [],
      codeLanguages: extractCodeFenceLanguages(text),
    });
  }

  if (turns.length === 0) return null;
  const projectHint = String(raw.directory ?? raw.project ?? raw.cwd ?? '');
  const { projectName, projectPathHash } = normalizeProjectIdentity(projectHint, 'OpenCode Project');

  return {
    id: String(raw.id ?? basename(filePath, '.json')),
    source: 'opencode',
    projectName,
    projectPathHash,
    startedAt: turns[0]!.timestamp,
    endedAt: turns[turns.length - 1]!.timestamp,
    models: [...modelSet],
    turns,
  };
}

export const opencodeAdapter: Adapter = {
  id: 'opencode',
  displayName: 'OpenCode',

  async discover(options?: DiscoverOptions): Promise<string[]> {
    const home = options?.homeDir ?? homedir();
    const xdgData = process.env.XDG_DATA_HOME || join(home, '.local', 'share');

    const candidateDbs = options?.customPaths?.length
      ? options.customPaths
      : [
          process.env.OPENCODE_DB ?? '',
          process.env.OPENCODE_DATA ? join(process.env.OPENCODE_DATA, 'opencode.db') : '',
          join(xdgData, 'opencode', 'opencode.db'),
          join(home, 'Library', 'Application Support', 'opencode', 'opencode.db'),
          process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'opencode', 'opencode.db') : '',
        ].filter(Boolean);

    const found = new Set<string>();
    for (const target of candidateDbs) {
      if (!(await pathExists(target))) continue;
      if (target.endsWith('.db') || target.endsWith('.sqlite')) {
        found.add(target);
      } else {
        const nested = await walkFiles(
          target,
          (_full, name) => name === 'opencode.db' || name.endsWith('.json'),
          4,
        );
        for (const f of nested) found.add(f);
      }
    }

    // Legacy pre-v1.2 flat JSON sessions
    if (!options?.customPaths?.length) {
      const legacyDir = join(xdgData, 'opencode', 'storage', 'session');
      if (await pathExists(legacyDir)) {
        const legacyFiles = await walkFiles(legacyDir, (_full, name) => name.endsWith('.json'), 4);
        for (const f of legacyFiles) found.add(f);
      }
    }

    return [...found].sort();
  },

  async parse(files: string[]): Promise<AdapterParseResult> {
    const sessions: NormalizedSession[] = [];
    const warnings: AdapterWarning[] = [];

    for (const file of files) {
      try {
        if (file.endsWith('.db') || file.endsWith('.sqlite')) {
          const parsed = await parseOpenCodeSqlite(file);
          sessions.push(...parsed);
        } else if (file.endsWith('.json')) {
          const parsed = await parseOpenCodeLegacyJson(file);
          if (parsed) sessions.push(parsed);
        }
      } catch (err) {
        warnings.push({
          adapter: 'opencode',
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
