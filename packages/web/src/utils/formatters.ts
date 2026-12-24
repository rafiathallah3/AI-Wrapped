import type { AgentSource } from '@ai-wrapped/core';

export type ShareCardTheme = 'kinetic' | 'crt' | 'editorial';

export function formatCompactNumber(n: number): string {
  if (!Number.isFinite(n)) return '0';
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString('en-US');
}

export function formatCurrency(usd: number): string {
  if (!Number.isFinite(usd) || usd <= 0) return '$0';
  if (usd >= 1000) return `$${Math.round(usd).toLocaleString('en-US')}`;
  if (usd >= 10) return `$${usd.toFixed(0)}`;
  return `$${usd.toFixed(2)}`;
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export const SOURCE_COLORS: Record<string, string> = {
  antigravity: '#34D399',
  'claude-code': '#F97316',
  codex: '#38BDF8',
  'gemini-cli': '#A78BFA',
  opencode: '#F43F5E',
};

export const SOURCE_LABELS: Record<string, string> = {
  antigravity: 'Antigravity',
  'claude-code': 'Claude Code',
  codex: 'Codex CLI',
  'gemini-cli': 'Gemini CLI',
  opencode: 'OpenCode',
};

export function getSourceLabel(source: AgentSource): string {
  return SOURCE_LABELS[source] ?? source;
}

export function getSourceColor(source: AgentSource): string {
  return SOURCE_COLORS[source] ?? '#94A3B8';
}
