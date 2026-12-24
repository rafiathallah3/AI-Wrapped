import { extname } from 'node:path';
import type { LanguageStat, NormalizedTurn } from '../schema.js';

interface LangMeta {
  name: string;
  color: string;
}

const EXT_TO_LANG: Record<string, LangMeta> = {
  '.ts': { name: 'TypeScript', color: '#3178C6' },
  '.tsx': { name: 'TypeScript', color: '#3178C6' },
  '.mts': { name: 'TypeScript', color: '#3178C6' },
  '.cts': { name: 'TypeScript', color: '#3178C6' },
  '.js': { name: 'JavaScript', color: '#F7DF1E' },
  '.jsx': { name: 'JavaScript', color: '#F7DF1E' },
  '.mjs': { name: 'JavaScript', color: '#F7DF1E' },
  '.cjs': { name: 'JavaScript', color: '#F7DF1E' },
  '.py': { name: 'Python', color: '#3776AB' },
  '.pyi': { name: 'Python', color: '#3776AB' },
  '.go': { name: 'Go', color: '#00ADD8' },
  '.rs': { name: 'Rust', color: '#DEA584' },
  '.java': { name: 'Java', color: '#E76F00' },
  '.kt': { name: 'Kotlin', color: '#A97BFF' },
  '.kts': { name: 'Kotlin', color: '#A97BFF' },
  '.swift': { name: 'Swift', color: '#F05138' },
  '.c': { name: 'C', color: '#555555' },
  '.h': { name: 'C/C++', color: '#659AD2' },
  '.cpp': { name: 'C++', color: '#F34B7D' },
  '.cc': { name: 'C++', color: '#F34B7D' },
  '.hpp': { name: 'C++', color: '#F34B7D' },
  '.cs': { name: 'C#', color: '#68217A' },
  '.rb': { name: 'Ruby', color: '#CC342D' },
  '.php': { name: 'PHP', color: '#777BB4' },
  '.gd': { name: 'GDScript', color: '#478CBF' },
  '.lua': { name: 'Lua', color: '#000080' },
  '.luau': { name: 'Luau', color: '#00A2FF' },
  '.dart': { name: 'Dart', color: '#00B4AB' },
  '.vue': { name: 'Vue', color: '#41B883' },
  '.svelte': { name: 'Svelte', color: '#FF3E00' },
  '.html': { name: 'HTML', color: '#E34F26' },
  '.css': { name: 'CSS', color: '#264DE4' },
  '.scss': { name: 'SCSS', color: '#CD6799' },
  '.sql': { name: 'SQL', color: '#E38C00' },
  '.sh': { name: 'Shell', color: '#89E051' },
  '.bash': { name: 'Shell', color: '#89E051' },
  '.zsh': { name: 'Shell', color: '#89E051' },
  '.ps1': { name: 'PowerShell', color: '#012456' },
  '.tf': { name: 'Terraform', color: '#7B42BC' },
  '.yaml': { name: 'YAML', color: '#CB171E' },
  '.yml': { name: 'YAML', color: '#CB171E' },
  '.json': { name: 'JSON', color: '#292929' },
  '.md': { name: 'Markdown', color: '#8B949E' },
  '.zig': { name: 'Zig', color: '#EC915C' },
  '.ex': { name: 'Elixir', color: '#6E4A7E' },
  '.exs': { name: 'Elixir', color: '#6E4A7E' },
};

const FENCE_TO_LANG: Record<string, LangMeta> = {
  ts: { name: 'TypeScript', color: '#3178C6' },
  tsx: { name: 'TypeScript', color: '#3178C6' },
  typescript: { name: 'TypeScript', color: '#3178C6' },
  js: { name: 'JavaScript', color: '#F7DF1E' },
  jsx: { name: 'JavaScript', color: '#F7DF1E' },
  javascript: { name: 'JavaScript', color: '#F7DF1E' },
  py: { name: 'Python', color: '#3776AB' },
  python: { name: 'Python', color: '#3776AB' },
  go: { name: 'Go', color: '#00ADD8' },
  golang: { name: 'Go', color: '#00ADD8' },
  rs: { name: 'Rust', color: '#DEA584' },
  rust: { name: 'Rust', color: '#DEA584' },
  java: { name: 'Java', color: '#E76F00' },
  kt: { name: 'Kotlin', color: '#A97BFF' },
  kotlin: { name: 'Kotlin', color: '#A97BFF' },
  swift: { name: 'Swift', color: '#F05138' },
  cpp: { name: 'C++', color: '#F34B7D' },
  'c++': { name: 'C++', color: '#F34B7D' },
  c: { name: 'C', color: '#555555' },
  cs: { name: 'C#', color: '#68217A' },
  csharp: { name: 'C#', color: '#68217A' },
  rb: { name: 'Ruby', color: '#CC342D' },
  ruby: { name: 'Ruby', color: '#CC342D' },
  php: { name: 'PHP', color: '#777BB4' },
  gdscript: { name: 'GDScript', color: '#478CBF' },
  gd: { name: 'GDScript', color: '#478CBF' },
  lua: { name: 'Lua', color: '#000080' },
  luau: { name: 'Luau', color: '#00A2FF' },
  dart: { name: 'Dart', color: '#00B4AB' },
  vue: { name: 'Vue', color: '#41B883' },
  svelte: { name: 'Svelte', color: '#FF3E00' },
  html: { name: 'HTML', color: '#E34F26' },
  css: { name: 'CSS', color: '#264DE4' },
  scss: { name: 'SCSS', color: '#CD6799' },
  sql: { name: 'SQL', color: '#E38C00' },
  sh: { name: 'Shell', color: '#89E051' },
  bash: { name: 'Shell', color: '#89E051' },
  zsh: { name: 'Shell', color: '#89E051' },
  shell: { name: 'Shell', color: '#89E051' },
  hcl: { name: 'Terraform', color: '#7B42BC' },
  terraform: { name: 'Terraform', color: '#7B42BC' },
  dockerfile: { name: 'Docker', color: '#2496ED' },
  docker: { name: 'Docker', color: '#2496ED' },
  zig: { name: 'Zig', color: '#EC915C' },
  elixir: { name: 'Elixir', color: '#6E4A7E' },
};

// Low-signal config/doc formats shouldn't crowd out real programming languages unless nothing else exists
const CONFIG_LANGUAGES = new Set(['JSON', 'YAML', 'Markdown']);

export function detectLanguageFromFilePath(filePath: string): LangMeta | null {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('dockerfile')) return { name: 'Docker', color: '#2496ED' };
  const ext = extname(lower);
  return EXT_TO_LANG[ext] ?? null;
}

export function detectLanguagesFromTurns(turns: NormalizedTurn[]): Map<string, { count: number; color: string }> {
  const counts = new Map<string, { count: number; color: string }>();

  const bump = (meta: LangMeta, weight: number) => {
    const existing = counts.get(meta.name);
    if (existing) {
      existing.count += weight;
    } else {
      counts.set(meta.name, { count: weight, color: meta.color });
    }
  };

  for (const turn of turns) {
    // 1. Tool-call file edits/reads carry highest signal (weight 3 for edits, 2 for reads)
    for (const tc of turn.toolCalls) {
      if (!tc.filePath) continue;
      const meta = detectLanguageFromFilePath(tc.filePath);
      if (meta) {
        bump(meta, tc.category === 'file_edit' ? 3 : 2);
      }
    }

    // 2. Fenced code blocks carry weight 1
    for (const fence of turn.codeLanguages) {
      const meta = FENCE_TO_LANG[fence.toLowerCase()];
      if (meta) bump(meta, 1);
    }
  }

  return counts;
}

export function rankLanguages(
  counts: Map<string, { count: number; color: string }>,
  limit = 8,
): LanguageStat[] {
  const entries = [...counts.entries()];
  const hasRealCode = entries.some(([name]) => !CONFIG_LANGUAGES.has(name));
  const filtered = hasRealCode ? entries.filter(([name]) => !CONFIG_LANGUAGES.has(name)) : entries;

  filtered.sort((a, b) => b[1].count - a[1].count);
  const top = filtered.slice(0, limit);
  const total = top.reduce((sum, [, v]) => sum + v.count, 0) || 1;

  return top.map(([language, { count, color }]) => ({
    language,
    count,
    color,
    sharePercent: Math.round((count / total) * 1000) / 10,
  }));
}
