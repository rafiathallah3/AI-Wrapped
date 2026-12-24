#!/usr/bin/env node
/* DEV DIARY
 * [24/12/2026 16:38] Local-first CLI entrypoint for ai-wrapped. Every scan runs strictly on-device;
 * optional AI persona enhancement requires explicit user opt-in and offers a byte-for-byte digest
 * preview before any network call fires.
 */

import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Command } from 'commander';
import * as p from '@clack/prompts';
import pc from 'picocolors';
import {
  buildRedactedPromptDigest,
  buildWrappedReport,
  detectAvailableAiProviders,
  enhanceArchetypeWithAi,
  generateDemoReport,
  scanAllAdapters,
  type AgentSource,
  type AiProviderKind,
  type DetectedAiProvider,
  type NormalizedSession,
  type WrappedReport,
} from '@ai-wrapped/core';
import {
  injectReportIntoHtml,
  loadWebTemplateHtml,
  openInBrowser,
  startLocalReplayServer,
} from './server.js';
import { printAnimatedBanner, renderTerminalMiniWrapped } from './terminalRecap.js';

interface CliOptions {
  year?: string;
  last?: string;
  allTime?: boolean;
  from?: string;
  to?: string;
  adapters?: string;
  path?: string[];
  ai?: boolean;
  provider?: AiProviderKind;
  model?: string;
  anonymize?: boolean;
  exportHtml?: string;
  exportJson?: string;
  port?: string;
  open: boolean;
  demo?: boolean;
}

function parseCustomPaths(entries?: string[]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  if (!entries) return out;
  for (const item of entries) {
    const eq = item.indexOf('=');
    if (eq === -1) continue;
    const adapterId = item.slice(0, eq).trim();
    const dir = item.slice(eq + 1).trim();
    if (!adapterId || !dir) continue;
    const list = out[adapterId] ?? [];
    list.push(resolve(dir));
    out[adapterId] = list;
  }
  return out;
}

function parseRequestedWindow(opts: CliOptions, now: Date):
  | { id: string; label: string; fromMs?: number; toMs?: number }
  | undefined {
  if (opts.allTime) {
    return { id: 'all-time', label: 'All Time' };
  }
  if (opts.year) {
    const y = Number.parseInt(opts.year, 10);
    if (Number.isFinite(y) && y >= 2020 && y <= 2100) {
      return {
        id: String(y),
        label: `${y} Wrapped`,
        fromMs: new Date(y, 0, 1, 0, 0, 0).getTime(),
        toMs: new Date(y, 11, 31, 23, 59, 59, 999).getTime(),
      };
    }
  }
  if (opts.last) {
    const m = opts.last.trim().match(/^(\d+)([dwm]?)$/i);
    if (m) {
      const n = Number.parseInt(m[1]!, 10);
      const unit = (m[2] || 'd').toLowerCase();
      const days = unit === 'w' ? n * 7 : unit === 'm' ? n * 30 : n;
      return {
        id: `last-${days}d`,
        label: `Last ${days} Days`,
        fromMs: now.getTime() - days * 86_400_000,
        toMs: now.getTime(),
      };
    }
  }
  if (opts.from || opts.to) {
    const fromMs = opts.from ? Date.parse(opts.from) : undefined;
    const toMs = opts.to ? Date.parse(opts.to) + 86_399_999 : undefined;
    return {
      id: 'custom',
      label: `${opts.from ?? 'Start'} → ${opts.to ?? 'Now'}`,
      fromMs: Number.isFinite(fromMs) ? fromMs : undefined,
      toMs: Number.isFinite(toMs) ? toMs : undefined,
    };
  }
  return undefined;
}

function bakeAnonymization(report: WrappedReport): WrappedReport {
  const cloned = structuredClone(report);
  cloned.defaultAnonymized = true;
  for (const period of Object.values(cloned.periods)) {
    for (const proj of period.topProjects) {
      proj.name = proj.codename;
    }
    if (period.longestSpiral) {
      period.longestSpiral.projectName = period.longestSpiral.projectCodename;
    }
    if (period.promptHallOfFame.shortestLazy) {
      period.promptHallOfFame.shortestLazy.projectName = period.promptHallOfFame.shortestLazy.projectCodename;
    }
    if (period.promptHallOfFame.longestSpec) {
      period.promptHallOfFame.longestSpec.projectName = period.promptHallOfFame.longestSpec.projectCodename;
    }
  }
  return cloned;
}

async function maybeEnhanceWithAi(
  report: WrappedReport,
  sessions: NormalizedSession[],
  opts: CliOptions,
): Promise<void> {
  // Explicit --no-ai skips immediately
  if (opts.ai === false) return;

  const isInteractive = Boolean(process.stdin.isTTY && process.stdout.isTTY);
  const explicitAi = opts.ai === true || Boolean(opts.provider);
  if (!explicitAi && !isInteractive) return;

  const providers = await detectAvailableAiProviders();
  if (providers.length === 0) {
    if (explicitAi) {
      p.log.warn(
        'No local Ollama instance or API key (GEMINI_API_KEY / ANTHROPIC_API_KEY / OPENAI_API_KEY) found. Keeping deterministic persona.',
      );
    }
    return;
  }

  const targetPeriod = report.periods[report.defaultPeriodId] ?? Object.values(report.periods)[0];
  if (!targetPeriod) return;

  const digest = buildRedactedPromptDigest(targetPeriod, sessions);
  const kb = (digest.byteSize / 1024).toFixed(1);

  let chosenProvider: DetectedAiProvider | undefined;

  if (opts.provider) {
    chosenProvider = providers.find((pr) => pr.kind === opts.provider);
    if (!chosenProvider) {
      p.log.warn(`Requested provider "${opts.provider}" not available. Keeping local persona.`);
      return;
    }
  } else if (explicitAi && !isInteractive) {
    chosenProvider = providers[0];
  } else {
    const selection = await p.select({
      message: `Enhance your Archetype & Roast with AI? (redacted digest: ${kb} KB, zero code/secrets)`,
      options: [
        { value: '__skip__', label: 'Skip — keep 100% offline deterministic persona' },
        ...providers.map((pr) => ({
          value: pr.kind,
          label: pr.label,
        })),
      ],
    });
    if (p.isCancel(selection) || selection === '__skip__') return;
    chosenProvider = providers.find((pr) => pr.kind === selection);
  }

  if (!chosenProvider) return;

  if (isInteractive && !explicitAi) {
    const preview = await p.confirm({
      message: `Preview exact ${kb} KB redacted payload before sending to ${chosenProvider.label}?`,
      initialValue: false,
    });
    if (p.isCancel(preview)) return;
    if (preview) {
      p.note(JSON.stringify(digest, null, 2).slice(0, 2600), `Exact Redacted Digest (${kb} KB)`);
      const proceed = await p.confirm({
        message: `Send this redacted digest to ${chosenProvider.label}?`,
        initialValue: true,
      });
      if (p.isCancel(proceed) || !proceed) return;
    }
  }

  const spin = p.spinner();
  spin.start(`Generating AI persona & roast via ${chosenProvider.label}...`);
  try {
    const enhanced = await enhanceArchetypeWithAi(digest, chosenProvider, opts.model);
    if (enhanced) {
      targetPeriod.archetype = enhanced;
      spin.stop(`AI persona upgraded (${enhanced.providerLabel})!`);
    } else {
      spin.stop('Provider returned unexpected JSON — kept local persona.');
    }
  } catch (err) {
    spin.stop(`AI step skipped (${err instanceof Error ? err.message : String(err)}) — kept local persona.`);
  }
}

async function main(): Promise<void> {
  const program = new Command();
  program
    .name('ai-wrapped')
    .description('Spotify Wrapped for your AI coding era — 100% local & privacy-first')
    .version('0.1.0')
    .option('--year <YYYY>', 'Focus replay on a calendar year (e.g. 2026)')
    .option('--last <duration>', 'Focus replay on a recent window (e.g. 30d, 12w, 3m)')
    .option('--all-time', 'Focus replay on all available history')
    .option('--from <YYYY-MM-DD>', 'Custom window start date')
    .option('--to <YYYY-MM-DD>', 'Custom window end date')
    .option('--adapters <list>', 'Comma-separated adapters (antigravity,claude-code,codex,gemini-cli,opencode)')
    .option('--path <adapter=dir>', 'Custom log directory override (repeatable)', (v, prev: string[]) => [...prev, v], [])
    .option('--ai', 'Enable optional AI persona/roast enhancement')
    .option('--no-ai', 'Force 100% offline mode with zero LLM prompts')
    .option('--provider <kind>', 'AI provider: ollama | gemini | anthropic | openai')
    .option('--model <name>', 'Override AI model name')
    .option('--anonymize', 'Replace real project names with NDA-safe codenames in exports & UI')
    .option('--export-html <file>', 'Write a self-contained offline HTML replay file')
    .option('--export-json <file>', 'Write raw computed WrappedReport JSON')
    .option('--port <number>', 'Localhost server port (default: random free port)')
    .option('--no-open', 'Do not launch browser / server after exporting')
    .option('--demo', 'Preview with rich synthetic multi-agent demo data')
    .parse(process.argv);

  const opts = program.opts<CliOptions>();
  const now = new Date();

  await printAnimatedBanner();
  p.intro(pc.bgGreen(pc.black(' AI WRAPPED v2 ')) + pc.dim('  Local-First Multi-Agent Replay'));

  let report: WrappedReport;
  let scannedSessions: NormalizedSession[] = [];

  if (opts.demo) {
    const year = opts.year ? Number.parseInt(opts.year, 10) || 2026 : 2026;
    report = generateDemoReport(year);
    p.log.info('Loaded rich multi-agent synthetic demo dataset (Antigravity, Claude Code, Codex, Gemini CLI, OpenCode).');
  } else {
    const includeIds = opts.adapters
      ? (opts.adapters.split(',').map((s) => s.trim()).filter(Boolean) as AgentSource[])
      : undefined;
    const customPathsByAdapter = parseCustomPaths(opts.path);

    const spin = p.spinner();
    spin.start('Scanning local AI coding agent transcripts...');
    const scan = await scanAllAdapters({ includeIds, customPathsByAdapter });
    scannedSessions = scan.sessions;
    spin.stop(`Scanned ${scan.sessions.length} session(s) across ${scan.summaries.length} adapter(s).`);

    const lines = scan.summaries.map((s) => {
      const icon = s.sessionsFound > 0 ? pc.green('●') : pc.dim('○');
      const warnTag = s.warnings > 0 ? pc.yellow(` (${s.warnings} warning${s.warnings === 1 ? '' : 's'})`) : '';
      return `${icon} ${s.displayName.padEnd(14)} ${String(s.sessionsFound).padStart(4)} sessions  ${pc.dim(`(${s.filesScanned} files)`)}${warnTag}`;
    });
    p.note(lines.join('\n'), 'Discovered Local Sources');

    if (scan.sessions.length === 0) {
      p.log.warn('No local coding agent transcripts were found on this machine.');
      p.log.info(`Try ${pc.cyan('ai-wrapped --demo')} to preview the full 13-slide Wrapped experience, or pass ${pc.cyan('--path adapter=/dir')}.`);
      p.outro('Done.');
      return;
    }

    const requestedWindow = parseRequestedWindow(opts, now);
    report = buildWrappedReport({
      sessions: scan.sessions,
      adapters: scan.summaries,
      warnings: scan.warnings,
      defaultAnonymized: Boolean(opts.anonymize),
      requestedWindow,
      now,
    });

    await maybeEnhanceWithAi(report, scannedSessions, opts);
  }

  if (opts.anonymize) {
    report = bakeAnonymization(report);
  }

  const activePeriod = report.periods[report.defaultPeriodId] ?? Object.values(report.periods)[0]!;
  console.log('\n' + renderTerminalMiniWrapped(activePeriod, Boolean(opts.anonymize)) + '\n');

  let htmlContent: string | null = null;
  const needHtml = Boolean(opts.exportHtml) || opts.open;
  if (needHtml) {
    const template = await loadWebTemplateHtml();
    htmlContent = injectReportIntoHtml(template, report);
  }

  if (opts.exportJson) {
    const outPath = resolve(opts.exportJson);
    await writeFile(outPath, JSON.stringify(report, null, 2), 'utf8');
    p.log.success(`Exported JSON report → ${pc.cyan(outPath)}`);
  }

  if (opts.exportHtml && htmlContent) {
    const outPath = resolve(opts.exportHtml);
    await writeFile(outPath, htmlContent, 'utf8');
    p.log.success(`Exported standalone offline HTML → ${pc.cyan(outPath)}`);
  }

  if (!opts.open) {
    p.outro('Exports complete (--no-open set).');
    return;
  }

  if (!htmlContent) {
    p.outro('Done.');
    return;
  }

  const port = opts.port ? Number.parseInt(opts.port, 10) || 0 : 0;
  const { url, close } = await startLocalReplayServer(htmlContent, port);
  p.log.step(`Interactive Wrapped replay ready at ${pc.cyan(pc.underline(url))}`);
  p.log.info(pc.dim('Bound strictly to 127.0.0.1 (local-only). Press Ctrl+C to stop.'));
  openInBrowser(url);

  const shutdown = async () => {
    await close();
    p.outro('Thanks for unwrapping your AI era!');
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error(pc.red('ai-wrapped failed:'), err instanceof Error ? err.message : err);
  process.exit(1);
});
