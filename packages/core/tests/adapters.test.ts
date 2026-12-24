import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  antigravityAdapter,
  claudeCodeAdapter,
  codexAdapter,
  geminiCliAdapter,
  scanAllAdapters,
} from '../src/adapters/index.js';
import { extractAntigravityUserPrompt } from '../src/adapters/antigravity.js';
import { categorizeToolName, isSystemOrNonProjectName } from '../src/adapters/utils.js';
import { formatModelDisplayName } from '../src/analytics/pricing.js';

const tempDirs: string[] = [];

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'ai-wrapped-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    await rm(dir, { recursive: true, force: true });
  }
});

describe('Tier-1 Coding Agent Adapters & v2 Audit Fixes', () => {
  it('parses Antigravity transcript.jsonl, strips truncated XML tags, detects subagents & filters OS dirs', async () => {
    const root = await makeTempDir();
    // 1. Real user session in antigravity-ide/brain
    const logDir = join(root, '.gemini', 'antigravity-ide', 'brain', 'conv-123', '.system_generated', 'logs');
    await mkdir(logDir, { recursive: true });
    const file = join(logDir, 'transcript.jsonl');

    const lines = [
      JSON.stringify({
        step_index: 0,
        source: 'USER_EXPLICIT',
        type: 'USER_INPUT',
        created_at: '2026-10-20T10:00:00Z',
        content:
          '<USER_REQUEST>\nPlease refactor the parser cleanly!\n<truncated 1200 bytes>',
      }),
      '{ malformed json line should be skipped cleanly }',
      JSON.stringify({
        step_index: 1,
        source: 'MODEL',
        type: 'PLANNER_RESPONSE',
        created_at: '2026-10-20T10:01:00Z',
        model: 'gemini-4-neon-xhigh',
        input_tokens: 4000,
        cache_read_tokens: 12000,
        output_tokens: 850,
        content: 'Done!\n```ts\nexport const x = 1;\n```',
        tool_calls: [
          { name: 'edit_file', args: { Path: '/home/dev/Projects/rocket-app/src/parser.ts' } },
          { name: 'update_steps', args: {} },
          { name: 'call_mcp_tool', args: {} },
        ],
      }),
    ];
    await writeFile(file, lines.join('\n'), 'utf8');

    // 2. Zero-prompt subagent session touching Downloads (must flag isSubagent + isAdhocProject)
    const subDir = join(root, '.gemini', 'antigravity-cli', 'brain', 'sub-999', '.system_generated', 'logs');
    await mkdir(subDir, { recursive: true });
    await writeFile(
      join(subDir, 'transcript.jsonl'),
      JSON.stringify({
        step_index: 0,
        source: 'MODEL',
        type: 'PLANNER_RESPONSE',
        created_at: '2026-12-20T11:00:00Z',
        model: 'gemini-4-neon-low',
        input_tokens: 2000,
        cache_read_tokens: 8000,
        output_tokens: 500,
        content: 'Subagent done.',
        tool_calls: [{ name: 'read_file', args: { Path: '/home/dev/Downloads/report.pdf' } }],
      }),
      'utf8',
    );

    const discovered = await antigravityAdapter.discover({ homeDir: root });
    expect(discovered).toHaveLength(2);

    const res = await antigravityAdapter.parse(discovered);
    expect(res.warnings).toHaveLength(1);
    expect(res.sessions).toHaveLength(2);

    const mainSess = res.sessions.find((s) => s.id === 'conv-123')!;
    expect(mainSess.projectName).toBe('rocket-app');
    expect(mainSess.isAdhocProject).toBe(false);
    expect(mainSess.isSubagent).toBe(false);
    expect(mainSess.turns[0]!.text).toBe('Please refactor the parser cleanly!');
    expect(mainSess.turns[0]!.text).not.toContain('<USER_REQUEST>');
    expect(mainSess.turns[1]!.toolCalls.map((t) => t.category)).toEqual(['file_edit', 'planning', 'mcp']);

    const subSess = res.sessions.find((s) => s.id === 'sub-999')!;
    expect(subSess.isSubagent).toBe(true);
    expect(subSess.isAdhocProject).toBe(true);
  });

  it('strips truncated <USER_REQUEST>, categorizes planning/mcp tools, and normalizes model names', () => {
    const truncated = '<USER_REQUEST>\nHey bro help me fix this\n<ADDITIONAL_METADATA>\n/grill-me junk';
    expect(extractAntigravityUserPrompt(truncated)).toBe('Hey bro help me fix this');

    expect(categorizeToolName('update_steps')).toBe('planning');
    expect(categorizeToolName('ask_question')).toBe('planning');
    expect(categorizeToolName('send_message')).toBe('agent');
    expect(categorizeToolName('call_mcp_tool')).toBe('mcp');
    expect(categorizeToolName('mcp_agy-fast_fast_batch_search')).toBe('search');

    expect(isSystemOrNonProjectName('Downloads')).toBe(true);
    expect(isSystemOrNonProjectName('tmp')).toBe(true);
    expect(isSystemOrNonProjectName('data.csv')).toBe(true);
    expect(isSystemOrNonProjectName('rps-showdown')).toBe(false);
    expect(isSystemOrNonProjectName('quickshell')).toBe(false);

    expect(formatModelDisplayName('gemini-4-neon-xhigh')).toBe('Gemini Neon (XHigh)');
    expect(formatModelDisplayName('gemini-4-neon-low')).toBe('Gemini Neon (Low)');
    expect(formatModelDisplayName('gemini-4-hydrogen-tiered-high')).toBe('Gemini Hydrogen (High)');
  });

  it('deduplicates Claude Code streaming assistant chunks by message.id without inflating tokens', async () => {
    const root = await makeTempDir();
    const projDir = join(root, '-home-dev-code-stellar');
    await mkdir(projDir, { recursive: true });
    const file = join(projDir, 'sess-abc.jsonl');

    const lines = [
      JSON.stringify({
        type: 'user',
        uuid: 'u1',
        sessionId: 'sess-abc',
        timestamp: '2026-11-10T08:00:00Z',
        cwd: '/home/dev/code/stellar',
        message: { role: 'user', content: 'Fix the failing unit test please' },
      }),
      JSON.stringify({
        type: 'assistant',
        uuid: 'a1',
        sessionId: 'sess-abc',
        timestamp: '2026-11-10T08:00:05Z',
        message: {
          id: 'msg_01',
          role: 'assistant',
          model: 'claude-sonnet-4-5',
          content: [{ type: 'text', text: 'Looking into' }],
          usage: { input_tokens: 1000, output_tokens: 10, cache_read_input_tokens: 5000, cache_creation_input_tokens: 200 },
        },
      }),
      JSON.stringify({
        type: 'assistant',
        uuid: 'a2',
        sessionId: 'sess-abc',
        timestamp: '2026-11-10T08:00:12Z',
        message: {
          id: 'msg_01',
          role: 'assistant',
          model: 'claude-sonnet-4-5',
          content: [
            { type: 'text', text: 'Looking into the failing test and patching it now.' },
            { type: 'tool_use', name: 'Edit', input: { file_path: '/home/dev/code/stellar/src/app.ts' } },
          ],
          usage: { input_tokens: 1000, output_tokens: 240, cache_read_input_tokens: 5000, cache_creation_input_tokens: 200 },
        },
      }),
      JSON.stringify({
        type: 'user',
        uuid: 'u2',
        sessionId: 'sess-abc',
        timestamp: '2026-11-10T08:00:13Z',
        message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: 'ok' }] },
      }),
    ];
    await writeFile(file, lines.join('\n'), 'utf8');

    const res = await claudeCodeAdapter.parse([file]);
    expect(res.sessions).toHaveLength(1);
    const sess = res.sessions[0]!;
    expect(sess.projectName).toBe('stellar');
    expect(sess.turns).toHaveLength(2);
    expect(sess.turns[1]!.tokens).toEqual({
      input: 1000,
      output: 240,
      cacheRead: 5000,
      cacheWrite: 200,
    });
  });

  it('parses Codex CLI rollout jsonl and computes cumulative token deltas accurately', async () => {
    const root = await makeTempDir();
    const dayDir = join(root, '2026', '10', '05');
    await mkdir(dayDir, { recursive: true });
    const file = join(dayDir, 'rollout-2026-10-05-xyz.jsonl');

    const lines = [
      JSON.stringify({ timestamp: '2026-10-05T14:00:00Z', type: 'session_meta', payload: { id: 'cx-1', cwd: '/home/dev/pulse-api', model: 'gpt-5-codex' } }),
      JSON.stringify({ timestamp: '2026-10-05T14:00:01Z', type: 'response_item', payload: { role: 'user', content: [{ type: 'input_text', text: 'Add health check endpoint' }] } }),
      JSON.stringify({ timestamp: '2026-10-05T14:00:10Z', type: 'response_item', payload: { type: 'function_call', name: 'shell', arguments: '{"cmd":"go test ./..."}' } }),
      JSON.stringify({ timestamp: '2026-10-05T14:00:15Z', type: 'response_item', payload: { role: 'assistant', content: [{ type: 'output_text', text: 'Added `/healthz` in Go.' }] } }),
      JSON.stringify({ timestamp: '2026-10-05T14:00:16Z', type: 'event_msg', payload: { type: 'token_count', info: { total_token_usage: { input_tokens: 2000, cached_input_tokens: 800, output_tokens: 300 } } } }),
      JSON.stringify({ timestamp: '2026-10-05T14:01:00Z', type: 'response_item', payload: { role: 'assistant', content: [{ type: 'output_text', text: 'Tests pass!' }] } }),
      JSON.stringify({ timestamp: '2026-10-05T14:01:02Z', type: 'event_msg', payload: { type: 'token_count', info: { total_token_usage: { input_tokens: 3500, cached_input_tokens: 1800, output_tokens: 450 } } } }),
    ];
    await writeFile(file, lines.join('\n'), 'utf8');

    const res = await codexAdapter.parse([file]);
    expect(res.sessions).toHaveLength(1);
    const sess = res.sessions[0]!;
    expect(sess.projectName).toBe('pulse-api');
    const totalOut = sess.turns.reduce((sum, t) => sum + (t.tokens?.output ?? 0), 0);
    expect(totalOut).toBe(450);
  });

  it('parses Gemini CLI modern .jsonl and legacy .json session formats', async () => {
    const root = await makeTempDir();
    const chatsDir = join(root, 'abcd1234', 'chats');
    await mkdir(chatsDir, { recursive: true });
    await writeFile(join(root, 'abcd1234', '.project_root'), '/home/dev/Projects/ml-bench', 'utf8');

    const modernFile = join(chatsDir, 'session-2026-12-01.jsonl');
    await writeFile(
      modernFile,
      [
        JSON.stringify({ sessionId: 'gem-1', projectHash: 'abcd1234', startTime: '2026-12-01T09:00:00Z' }),
        JSON.stringify({ id: 'm1', role: 'user', content: 'Plot accuracy curve in python', timestamp: '2026-12-01T09:00:05Z' }),
        JSON.stringify({ id: 'm2', role: 'assistant', model: 'gemini-2.5-pro', content: '```python\nprint(1)\n```', tokens: { input: 1500, output: 200, cached: 500 }, timestamp: '2026-12-01T09:00:10Z' }),
      ].join('\n'),
      'utf8',
    );

    const legacyFile = join(chatsDir, 'session-2026-06-01.json');
    await writeFile(
      legacyFile,
      JSON.stringify({
        sessionId: 'gem-legacy',
        projectHash: 'abcd1234',
        messages: [
          { id: 'l1', role: 'user', content: 'Hello legacy gemini', timestamp: '2026-06-01T09:00:00Z' },
          { id: 'l2', role: 'gemini', content: 'Legacy reply here', timestamp: '2026-06-01T09:00:05Z' },
        ],
      }),
      'utf8',
    );

    const discovered = await geminiCliAdapter.discover({ customPaths: [root] });
    expect(discovered).toHaveLength(2);
    const res = await geminiCliAdapter.parse(discovered);
    expect(res.sessions).toHaveLength(2);
    expect(res.sessions[0]!.projectName).toBe('ml-bench');
  });

  it('parses OpenCode SQLite opencode.db (read-only)', async () => {
    const root = await makeTempDir();
    const dbPath = join(root, 'opencode.db');

    const modName = 'node:sqlite';
    const sqlite = (await import(modName)) as {
      DatabaseSync: new (path: string) => { exec(sql: string): void; close(): void };
    };
    const db = new sqlite.DatabaseSync(dbPath);
    db.exec(`
      CREATE TABLE session (id TEXT PRIMARY KEY, project TEXT, created_at INTEGER, model TEXT);
      CREATE TABLE message (id TEXT PRIMARY KEY, session_id TEXT, role TEXT, time_created INTEGER, model TEXT, tokens TEXT);
      CREATE TABLE part (id TEXT PRIMARY KEY, message_id TEXT, type TEXT, data TEXT);

      INSERT INTO session VALUES ('oc-s1', '/home/dev/Projects/nvim-lua', 1765000000000, '{"providerID":"anthropic","modelID":"claude-sonnet-4-5"}');
      INSERT INTO message VALUES ('m-u1', 'oc-s1', 'user', 1765000001000, NULL, NULL);
      INSERT INTO message VALUES ('m-a1', 'oc-s1', 'assistant', 1765000010000, '{"providerID":"anthropic","modelID":"claude-sonnet-4-5"}', '{"input":900,"output":320,"cache":{"read":4200,"write":100}}');
      INSERT INTO part VALUES ('p1', 'm-u1', 'text', '{"type":"text","text":"Configure treesitter in lua please"}');
      INSERT INTO part VALUES ('p2', 'm-a1', 'text', '{"type":"text","text":"Updated init.lua"}');
      INSERT INTO part VALUES ('p3', 'm-a1', 'tool', '{"type":"tool","tool":"write_file","state":{"input":{"filePath":"/home/dev/Projects/nvim-lua/init.lua"}}}');
    `);
    db.close();

    const scan = await scanAllAdapters({
      includeIds: ['opencode'],
      customPathsByAdapter: { opencode: [dbPath] },
    });
    expect(scan.sessions).toHaveLength(1);
    const sess = scan.sessions[0]!;
    expect(sess.projectName).toBe('nvim-lua');
    expect(sess.turns[1]!.tokens?.cacheRead).toBe(4200);
  });
});
