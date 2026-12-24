import { readFile, readdir, stat } from 'node:fs/promises';
import { homedir, userInfo } from 'node:os';
import { basename, join } from 'node:path';
import type { AgentSource, NormalizedToolCall, ToolCategory } from '../schema.js';
import { stableHash } from '../privacy/redactor.js';

export const AGENT_DISPLAY_NAMES: Record<string, string> = {
  antigravity: 'Antigravity',
  'claude-code': 'Claude Code',
  codex: 'Codex CLI',
  'gemini-cli': 'Gemini CLI',
  opencode: 'OpenCode',
};

export function getAgentDisplayName(source: AgentSource): string {
  return AGENT_DISPLAY_NAMES[source] ?? source;
}

export async function pathExists(p: string): Promise<boolean> {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

export async function walkFiles(
  rootDir: string,
  predicate: (fullPath: string, name: string) => boolean,
  maxDepth = 6,
): Promise<string[]> {
  const results: string[] = [];
  if (!(await pathExists(rootDir))) return results;

  async function walk(dir: string, depth: number): Promise<void> {
    if (depth > maxDepth) return;
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules' || entry.name === '.git') continue;
        await walk(full, depth + 1);
      } else if (entry.isFile() && predicate(full, entry.name)) {
        results.push(full);
      }
    }
  }

  await walk(rootDir, 0);
  return results;
}

export async function readJsonlFile(
  filePath: string,
): Promise<{ rows: Array<Record<string, unknown>>; malformedCount: number }> {
  const raw = await readFile(filePath, 'utf8');
  const lines = raw.split(/\r?\n/);
  const rows: Array<Record<string, unknown>> = [];
  let malformedCount = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        rows.push(parsed as Record<string, unknown>);
      }
    } catch {
      malformedCount += 1;
    }
  }
  return { rows, malformedCount };
}

export function extractCodeFenceLanguages(text: string): string[] {
  if (!text || !text.includes('```')) return [];
  const langs: string[] = [];
  const regex = /```([A-Za-z0-9_+#.-]{1,24})/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const raw = match[1]?.toLowerCase().trim();
    if (raw && raw !== 'text' && raw !== 'txt' && raw !== 'plaintext' && raw !== 'output') {
      langs.push(raw);
    }
  }
  return langs;
}

export function categorizeToolName(rawName: string): ToolCategory {
  const name = rawName.toLowerCase();

  // MCP / External Integrations (check before generic verbs like read/search)
  if (
    name === 'call_mcp_tool' ||
    name === 'list_resources' ||
    name === 'read_resource' ||
    name.startsWith('mcp_')
  ) {
    if (name.includes('batch_search')) return 'search';
    if (name.includes('quick_outline') || name.includes('read_slices')) return 'file_read';
    if (name.includes('run_checks')) return 'shell';
    if (name.includes('apply_edits')) return 'file_edit';
    return 'mcp';
  }

  // Planning & User Alignment
  if (
    name.includes('update_steps') ||
    name.includes('ask_question') ||
    name.includes('todowrite') ||
    name.includes('todo_write') ||
    name.includes('exitplanmode') ||
    name === 'plan'
  ) {
    return 'planning';
  }

  // Subagents, Swarms & Background Orchestration
  if (
    name.includes('subagent') ||
    name.includes('swarm') ||
    name.includes('send_message') ||
    name.includes('manage_task') ||
    name.includes('run_workflow') ||
    name === 'schedule' ||
    name === 'task' ||
    name.includes('agent')
  ) {
    return 'agent';
  }

  if (
    name.includes('bash') ||
    name.includes('shell') ||
    name.includes('command') ||
    name.includes('exec') ||
    name.includes('terminal') ||
    name.includes('run_checks')
  ) {
    return 'shell';
  }
  if (
    name.includes('edit') ||
    name.includes('write') ||
    name.includes('patch') ||
    name.includes('replace') ||
    name.includes('create_file') ||
    name.includes('notebookedit') ||
    name.includes('apply_edits')
  ) {
    return 'file_edit';
  }
  if (
    name.includes('read') ||
    name.includes('view') ||
    name.includes('cat') ||
    name.includes('outline') ||
    name.includes('slice')
  ) {
    return 'file_read';
  }
  if (
    name.includes('grep') ||
    name.includes('glob') ||
    name.includes('find') ||
    name.includes('search') ||
    name.includes('ls') ||
    name.includes('list_dir')
  ) {
    return name.includes('web') ? 'web' : 'search';
  }
  if (name.includes('web') || name.includes('fetch') || name.includes('browser') || name.includes('http')) {
    return 'web';
  }
  return 'other';
}

export function extractFilePathFromArgs(args: unknown): string | undefined {
  if (!args) return undefined;
  if (typeof args === 'string') {
    const trimmed = args.trim();
    if (trimmed.startsWith('{')) {
      try {
        return extractFilePathFromArgs(JSON.parse(trimmed));
      } catch {
        return undefined;
      }
    }
    const stripped = trimmed.replace(/^["']|["']$/g, '');
    if (/[\\/]/.test(stripped) && /\.[A-Za-z0-9]{1,8}$/.test(stripped)) {
      return stripped;
    }
    return undefined;
  }
  if (typeof args === 'object' && !Array.isArray(args)) {
    const obj = args as Record<string, unknown>;
    const candidateKeys = [
      'Path',
      'path',
      'file_path',
      'filePath',
      'TargetFile',
      'target_file',
      'filename',
      'file',
      'AbsolutePath',
    ];
    for (const key of candidateKeys) {
      const val = obj[key];
      if (typeof val === 'string' && val.trim()) {
        const cleaned = val.trim().replace(/^["']|["']$/g, '');
        if (cleaned) return cleaned;
      }
    }
  }
  return undefined;
}

export function buildToolCall(name: string, args?: unknown): NormalizedToolCall {
  return {
    name,
    category: categorizeToolName(name),
    filePath: extractFilePathFromArgs(args),
  };
}

const NON_PROJECT_NAMES = new Set([
  'downloads',
  'desktop',
  'documents',
  'pictures',
  'videos',
  'music',
  'public',
  'templates',
  'tmp',
  'temp',
  'bin',
  'sbin',
  'lib',
  'lib64',
  'include',
  'etc',
  'var',
  'usr',
  'opt',
  'root',
  'home',
  'users',
  'projects',
  'code',
  'repos',
  'workspace',
  'workspaces',
  'dev',
  'src',
  'scripts',
  'dist',
  'build',
  'cache',
  'logs',
  'log',
  'rules.d',
  'chrome',
  'chromium',
  'google-chrome',
  '.config',
  '.local',
  '.cache',
  'general workspace',
  'general & ad-hoc',
  'antigravity session',
  'claude project',
  'codex workspace',
  'gemini project',
  'opencode project',
]);

const FILE_EXT_PATTERN = /\.(csv|xlsx|xls|pdf|docx?|pptx?|txt|md|json|jsonl|ya?ml|toml|png|jpe?g|webp|gif|svg|mp4|mp3|zip|tar|gz|log|db|sqlite|ts|tsx|js|jsx|py|go|rs|gd|lua|sh|html|css|c|cpp|h|java|kt)$/i;

let cachedOsUser: string | null = null;
function getCurrentUsername(): string {
  if (cachedOsUser !== null) return cachedOsUser;
  try {
    cachedOsUser = userInfo().username.toLowerCase();
  } catch {
    cachedOsUser = basename(homedir()).toLowerCase();
  }
  return cachedOsUser;
}

/**
 * Returns true if a directory or folder name is an OS/home/temp/system folder or a bare filename
 * rather than a real coding project.
 */
export function isSystemOrNonProjectName(name: string, rawPath?: string): boolean {
  const lower = name.trim().toLowerCase();
  if (!lower || lower === '.' || lower === '..' || lower === '~') return true;
  if (lower === getCurrentUsername()) return true;
  if (NON_PROJECT_NAMES.has(lower)) return true;
  if (FILE_EXT_PATTERN.test(lower)) return true;

  if (rawPath) {
    const norm = rawPath.replace(/\\/g, '/').toLowerCase();
    if (
      norm.startsWith('/tmp/') ||
      norm === '/tmp' ||
      norm.startsWith('/etc/') ||
      norm.startsWith('/usr/') ||
      norm.startsWith('/var/') ||
      norm.includes('/downloads/') ||
      norm.endsWith('/downloads') ||
      norm.includes('/.gemini/') ||
      norm.includes('/.cache/')
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Turns a working directory or encoded project path into a clean human project name + stable hash
 * + `isAdhocProject` flag so system/home/temp folders don't pollute Top Projects.
 */
export function normalizeProjectIdentity(
  rawPath?: string,
  fallbackName = 'General & Ad-hoc',
): {
  projectName: string;
  projectPathHash: string;
  isAdhocProject: boolean;
} {
  if (!rawPath || !rawPath.trim()) {
    return {
      projectName: fallbackName,
      projectPathHash: stableHash(fallbackName),
      isAdhocProject: isSystemOrNonProjectName(fallbackName),
    };
  }
  const cleaned = rawPath.trim().replace(/[\\/]+$/, '');
  const base = basename(cleaned);
  if (!base || isSystemOrNonProjectName(base, cleaned)) {
    return {
      projectName: 'General & Ad-hoc',
      projectPathHash: stableHash('general-ad-hoc'),
      isAdhocProject: true,
    };
  }
  return {
    projectName: base,
    projectPathHash: stableHash(cleaned.toLowerCase()),
    isAdhocProject: false,
  };
}

export function estimateTokensFromText(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.round(text.length / 4));
}

export function toIsoTimestamp(value: unknown, fallbackIso: string): string {
  if (typeof value === 'string' && value.trim()) {
    const ms = Date.parse(value);
    if (!Number.isNaN(ms)) return new Date(ms).toISOString();
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    const ms = value > 1e12 ? value : value * 1000;
    return new Date(ms).toISOString();
  }
  return fallbackIso;
}

export function extractTextFromContent(content: unknown): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    const parts: string[] = [];
    for (const block of content) {
      if (typeof block === 'string') {
        parts.push(block);
      } else if (block && typeof block === 'object') {
        const obj = block as Record<string, unknown>;
        if (typeof obj.text === 'string') parts.push(obj.text);
        else if (typeof obj.content === 'string') parts.push(obj.content);
      }
    }
    return parts.join('\n').trim();
  }
  if (content && typeof content === 'object') {
    const obj = content as Record<string, unknown>;
    if (typeof obj.text === 'string') return obj.text;
    if (typeof obj.content === 'string') return obj.content;
  }
  return '';
}
