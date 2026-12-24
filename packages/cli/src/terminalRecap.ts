import pc from 'picocolors';
import type { WrappedPeriodReport } from '@ai-wrapped/core';

const BANNER_LINES = [
  '   █████╗ ██╗    ██╗    ██╗██████╗  █████╗ ██████╗ ██████╗ ███████╗██████╗ ',
  '  ██╔══██╗██║    ██║    ██║██╔══██╗██╔══██╗██╔══██╗██╔══██╗██╔════╝██╔══██╗',
  '  ███████║██║    ██║ █╗ ██║██████╔╝███████║██████╔╝██████╔╝█████╗  ██║  ██║',
  '  ██╔══██║██║    ██║███╗██║██╔══██╗██╔══██║██╔═══╝ ██╔═══╝ ██╔══╝  ██║  ██║',
  '  ██║  ██║██║    ╚███╔███╔╝██║  ██║██║  ██║██║     ██║     ███████╗██████╔╝',
  '  ╚═╝  ╚═╝╚═╝     ╚══╝╚══╝ ╚═╝  ╚═╝╚═╝  ╚═╝╚═╝     ╚═╝     ╚══════╝╚═════╝ ',
];

const SPARK_CHARS = ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'];

function rgb(r: number, g: number, b: number, text: string): string {
  return `\x1b[38;2;${r};${g};${b}m${text}\x1b[0m`;
}

function gradientLine(line: string): string {
  const len = Math.max(1, line.length - 1);
  let out = '';
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === ' ') {
      out += ' ';
      continue;
    }
    const t = i / len;
    // Emerald (52,211,153) -> Sky (56,189,248) -> Violet (167,139,250)
    let r: number;
    let g: number;
    let b: number;
    if (t < 0.5) {
      const k = t * 2;
      r = Math.round(52 + (56 - 52) * k);
      g = Math.round(211 + (189 - 211) * k);
      b = Math.round(153 + (248 - 153) * k);
    } else {
      const k = (t - 0.5) * 2;
      r = Math.round(56 + (167 - 56) * k);
      g = Math.round(189 + (139 - 189) * k);
      b = Math.round(248 + (250 - 248) * k);
    }
    out += rgb(r, g, b, ch);
  }
  return out;
}

function formatCompact(n: number): string {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString('en-US');
}

function bar(percent: number, width = 16): string {
  const clamped = Math.max(0, Math.min(100, percent));
  const filled = Math.round((clamped / 100) * width);
  return pc.green('█'.repeat(filled)) + pc.dim('░'.repeat(width - filled));
}

function sparkline(values: number[]): string {
  const max = Math.max(...values, 1);
  return values
    .map((v, idx) => {
      const level = Math.min(SPARK_CHARS.length - 1, Math.floor((v / max) * (SPARK_CHARS.length - 1)));
      const ch = SPARK_CHARS[level]!;
      if (v === max && v > 0) return pc.yellow(ch);
      if (idx <= 4) return pc.magenta(ch);
      return pc.cyan(ch);
    })
    .join('');
}

function padEndVisible(str: string, width: number): string {
  const plain = str.replace(/\x1b\[[0-9;]*m/g, '');
  const pad = Math.max(0, width - plain.length);
  return str + ' '.repeat(pad);
}

function truncateStr(s: string, max: number): string {
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

export async function printAnimatedBanner(): Promise<void> {
  const isTty = Boolean(process.stdout.isTTY);
  console.log('');
  for (const line of BANNER_LINES) {
    console.log(gradientLine(line));
    if (isTty) {
      await new Promise((r) => setTimeout(r, 24));
    }
  }
  console.log(
    `  ${pc.dim('Local-first Spotify Wrapped for your AI coding era · 100% private')}\n`,
  );
}

export function renderTerminalMiniWrapped(period: WrappedPeriodReport, anonymize: boolean): string {
  const W = 74;
  const top = pc.cyan(`╭${'─'.repeat(W)}╮`);
  const mid = pc.dim(`├${'─'.repeat(W)}┤`);
  const bot = pc.cyan(`╰${'─'.repeat(W)}╯`);
  const row = (content: string) =>
    `${pc.cyan('│')}  ${padEndVisible(content, W - 4)}  ${pc.cyan('│')}`;

  const lines: string[] = [
    top,
    row(
      `${pc.bold(pc.green(period.label.toUpperCase()))}  ${pc.dim('//')}  ${pc.bold(pc.magenta(truncateStr(period.archetype.title, 42)))}`,
    ),
    row(pc.dim(truncateStr(period.archetype.tagline, W - 4))),
    mid,
    row(
      `${pc.dim('Tokens:')} ${pc.bold(pc.green(formatCompact(period.tokens.total)))}  ` +
        `${pc.dim('API Value:')} ${pc.bold(pc.yellow(`~$${Math.round(period.estimatedApiValueUsd)}`))}  ` +
        `${pc.dim('Cache:')} ${pc.bold(pc.cyan(`${period.cacheHitRatePercent}%`))} ${pc.dim(`(~$${Math.round(period.estimatedCacheSavingsUsd)} saved)`)}`,
    ),
    row(
      `${pc.dim('Sessions:')} ${pc.bold(String(period.humanSessions))}` +
        (period.subagentRuns > 0 ? pc.magenta(` (+${period.subagentRuns} subagents)`) : '') +
        `  ${pc.dim('Days:')} ${pc.bold(String(period.activeDays))}  ` +
        `${pc.dim('Projects:')} ${pc.bold(String(period.distinctProjects))}  ` +
        `${pc.dim('Saved:')} ${pc.bold(pc.green(`${period.equivalencies.typingHoursSaved}h`))}`,
    ),
    mid,
  ];

  // Top Projects bar chart
  lines.push(row(pc.bold('TOP PROJECTS') + (anonymize ? pc.green(' (NDA SAFE)') : '')));
  const topProjs = period.topProjects.slice(0, 3);
  if (topProjs.length === 0) {
    lines.push(row(pc.dim('  (No named projects detected yet)')));
  } else {
    for (const proj of topProjs) {
      const name = truncateStr(anonymize ? proj.codename : proj.name, 22).padEnd(22);
      const shareStr = `${proj.sharePercent.toFixed(1)}%`.padStart(5);
      lines.push(
        row(`  ${pc.white(name)} ${bar(proj.sharePercent, 18)} ${pc.cyan(shareStr)} ${pc.dim(formatCompact(proj.totalTokens))}`),
      );
    }
  }

  // Top Languages bar chart
  lines.push(row(''));
  lines.push(row(pc.bold('TOP LANGUAGES')));
  const topLangs = period.topLanguages.slice(0, 4);
  for (const lang of topLangs) {
    const name = truncateStr(lang.language, 14).padEnd(14);
    const shareStr = `${lang.sharePercent.toFixed(1)}%`.padStart(5);
    lines.push(row(`  ${pc.white(name)} ${bar(lang.sharePercent, 22)} ${pc.yellow(shareStr)}`));
  }

  // 24h Sparkline & Rhythm
  lines.push(mid);
  lines.push(
    row(
      `${pc.bold('24H RHYTHM')}  ${sparkline(period.hourlyDistribution)}  ${pc.yellow(period.peakHourLabel)} ${pc.dim(`(${period.chronotypeBadge})`)}`,
    ),
  );
  lines.push(
    row(
      `${pc.bold('POLITENESS')}  ${bar(period.tone.politenessScore, 14)} ${pc.green(`${period.tone.politenessScore}/100`)}  ${pc.dim(`· ${period.tone.promptingStyle}`)}`,
    ),
  );

  // 1-liner Roast
  const firstRoast = period.archetype.roastLines[0];
  if (firstRoast) {
    lines.push(mid);
    lines.push(row(`${pc.yellow('🔥')} ${pc.italic(truncateStr(firstRoast, W - 7))}`));
  }

  lines.push(bot);
  return lines.join('\n');
}
