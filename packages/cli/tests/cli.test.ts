import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { afterEach, describe, expect, it } from 'vitest';
import type { WrappedReport } from '@ai-wrapped/core';

const execFileAsync = promisify(execFile);
const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop()!;
    await rm(d, { recursive: true, force: true });
  }
});

describe('ai-wrapped CLI End-to-End Smoke Test', () => {
  it('runs --demo with --anonymize and exports valid JSON + self-contained offline HTML', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ai-wrapped-cli-'));
    tempDirs.push(dir);
    const jsonOut = join(dir, 'report.json');
    const htmlOut = join(dir, 'replay.html');
    const cliEntry = resolve(process.cwd(), 'packages/cli/dist/index.js');

    const { stdout } = await execFileAsync(process.execPath, [
      cliEntry,
      '--demo',
      '--no-open',
      '--no-ai',
      '--anonymize',
      '--export-json',
      jsonOut,
      '--export-html',
      htmlOut,
    ]);

    expect(stdout).toContain('TOP PROJECTS (NDA SAFE)');
    expect(stdout).toContain('24H RHYTHM');
    expect(stdout).toContain('Exported JSON report');
    expect(stdout).toContain('Exported standalone offline HTML');

    const report = JSON.parse(await readFile(jsonOut, 'utf8')) as WrappedReport;
    expect(report.isDemo).toBe(true);
    expect(report.defaultAnonymized).toBe(true);
    const p2026 = report.periods['2026']!;
    // NDA anonymization must replace real project names with codenames
    expect(p2026.topProjects[0]!.name).toMatch(/^Project /);
    expect(p2026.topProjects[0]!.name).not.toBe('ai-wrapped');

    const html = await readFile(htmlOut, 'utf8');
    expect(html.toLowerCase()).toContain('<!doctype html>');
    expect(html).toContain('window.__AI_WRAPPED_DATA__');
    expect(html).not.toContain('// __AI_WRAPPED_DATA_INJECTION__');
  });
});
