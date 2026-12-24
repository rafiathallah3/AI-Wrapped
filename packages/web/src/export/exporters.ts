import { toPng } from 'html-to-image';
import type { WrappedPeriodReport, WrappedReport } from '@ai-wrapped/core';
import {
  formatCompactNumber,
  formatCurrency,
  getSourceLabel,
  type ShareCardTheme,
} from '../utils/formatters';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function truncate(str: string, max: number): string {
  return str.length > max ? `${str.slice(0, max - 1)}…` : str;
}

export async function renderCardToPngBlob(
  node: HTMLElement,
  theme: ShareCardTheme,
): Promise<Blob> {
  const dataUrl = await toPng(node, {
    cacheBust: true,
    pixelRatio: 2,
    backgroundColor: theme === 'editorial' ? '#F5F1E8' : theme === 'crt' ? '#040B07' : '#090B14',
  });
  const res = await fetch(dataUrl);
  return res.blob();
}

export async function exportCardAsPng(
  node: HTMLElement,
  periodId: string,
  theme: ShareCardTheme,
): Promise<void> {
  const blob = await renderCardToPngBlob(node, theme);
  triggerDownload(blob, `ai-wrapped-${periodId}-${theme}.png`);
}

export async function copyCardPngToClipboard(
  node: HTMLElement,
  theme: ShareCardTheme,
): Promise<void> {
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
    throw new Error('Clipboard image copy is not supported in this browser');
  }
  const blob = await renderCardToPngBlob(node, theme);
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
}

export function buildShareSummaryText(period: WrappedPeriodReport, anonymize: boolean): string {
  const topProj = period.topProjects[0]
    ? anonymize
      ? period.topProjects[0].codename
      : period.topProjects[0].name
    : 'my projects';
  const topModel = period.mostLoyalModel?.displayName ?? 'AI';
  return [
    `My ${period.label} AI Wrapped: "${period.archetype.title}"`,
    `${period.activeDays} active days (${period.longestStreakDays}d streak) · ${formatCompactNumber(period.tokens.total)} tokens · ${period.cacheHitRatePercent}% cache hit rate`,
    `Most loyal model: ${topModel} · #1 project: ${topProj}`,
    `Generated locally with npx ai-code-wrapped`,
  ].join('\n');
}

export function exportCardAsSvg(
  period: WrappedPeriodReport,
  theme: ShareCardTheme,
  anonymize: boolean,
): void {
  const palette =
    theme === 'editorial'
      ? {
          bg: '#F5F1E8',
          card: '#EFE9DC',
          border: '#1A1A1A',
          text: '#111111',
          muted: '#52524C',
          accent: '#FF3B1F',
          accent2: '#0F766E',
          font: 'system-ui, -apple-system, sans-serif',
        }
      : theme === 'crt'
        ? {
            bg: '#040B07',
            card: '#08170F',
            border: '#10B981',
            text: '#6EE7B7',
            muted: '#34D399',
            accent: '#34D399',
            accent2: '#FBBF24',
            font: 'ui-monospace, SFMono-Regular, Menlo, monospace',
          }
        : {
            bg: '#090B14',
            card: '#121629',
            border: '#273052',
            text: '#F8FAFC',
            muted: '#94A3B8',
            accent: '#34D399',
            accent2: '#A78BFA',
            font: 'system-ui, -apple-system, sans-serif',
          };

  const topProj = period.topProjects[0]
    ? anonymize
      ? period.topProjects[0].codename
      : period.topProjects[0].name
    : 'General';
  const topLang = period.topLanguages[0]?.language ?? 'Mixed';
  const topModel = period.mostLoyalModel?.displayName ?? 'AI';
  const agentsList = period.sourceShare
    .slice(0, 4)
    .map((s) => getSourceLabel(s.source))
    .join(' · ');

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="675" viewBox="0 0 1200 675">
  <rect width="1200" height="675" rx="28" fill="${palette.bg}" />
  <rect x="24" y="24" width="1152" height="627" rx="22" fill="none" stroke="${palette.border}" stroke-width="2" />

  <text x="64" y="88" fill="${palette.accent}" font-family="${palette.font}" font-size="18" font-weight="700" letter-spacing="3">AI WRAPPED // ${escapeXml(period.label.toUpperCase())}</text>
  <text x="64" y="142" fill="${palette.text}" font-family="${palette.font}" font-size="44" font-weight="800">${escapeXml(truncate(period.archetype.title, 38))}</text>
  <text x="64" y="176" fill="${palette.muted}" font-family="${palette.font}" font-size="20">${escapeXml(truncate(period.archetype.tagline, 78))}</text>

  <!-- Stat Row 1 -->
  <rect x="64" y="212" width="336" height="148" rx="18" fill="${palette.card}" stroke="${palette.border}" />
  <text x="88" y="250" fill="${palette.muted}" font-family="${palette.font}" font-size="14" font-weight="600">TOTAL TOKENS</text>
  <text x="88" y="306" fill="${palette.accent}" font-family="${palette.font}" font-size="48" font-weight="800">${escapeXml(formatCompactNumber(period.tokens.total))}</text>
  <text x="88" y="338" fill="${palette.muted}" font-family="${palette.font}" font-size="15">Est. API Value ${escapeXml(formatCurrency(period.estimatedApiValueUsd))} · ${period.novelEquivalents} novels</text>

  <rect x="424" y="212" width="336" height="148" rx="18" fill="${palette.card}" stroke="${palette.border}" />
  <text x="448" y="250" fill="${palette.muted}" font-family="${palette.font}" font-size="14" font-weight="600">CACHE HIT RATE</text>
  <text x="448" y="306" fill="${palette.accent2}" font-family="${palette.font}" font-size="48" font-weight="800">${period.cacheHitRatePercent}%</text>
  <text x="448" y="338" fill="${palette.muted}" font-family="${palette.font}" font-size="15">Saved ~${escapeXml(formatCurrency(period.estimatedCacheSavingsUsd))} via caching</text>

  <rect x="784" y="212" width="352" height="148" rx="18" fill="${palette.card}" stroke="${palette.border}" />
  <text x="808" y="250" fill="${palette.muted}" font-family="${palette.font}" font-size="14" font-weight="600">TOP PROJECT (${period.distinctProjects} TOTAL)</text>
  <text x="808" y="302" fill="${palette.text}" font-family="${palette.font}" font-size="34" font-weight="800">${escapeXml(truncate(topProj, 19))}</text>
  <text x="808" y="338" fill="${palette.muted}" font-family="${palette.font}" font-size="15">Top Language: ${escapeXml(topLang)} · ${period.activeDays} active days</text>

  <!-- Stat Row 2 -->
  <rect x="64" y="384" width="336" height="148" rx="18" fill="${palette.card}" stroke="${palette.border}" />
  <text x="88" y="422" fill="${palette.muted}" font-family="${palette.font}" font-size="14" font-weight="600">MOST LOYAL MODEL</text>
  <text x="88" y="472" fill="${palette.text}" font-family="${palette.font}" font-size="28" font-weight="800">${escapeXml(truncate(topModel, 22))}</text>
  <text x="88" y="508" fill="${palette.muted}" font-family="${palette.font}" font-size="15">${escapeXml(truncate(agentsList, 36))}</text>

  <rect x="424" y="384" width="336" height="148" rx="18" fill="${palette.card}" stroke="${palette.border}" />
  <text x="448" y="422" fill="${palette.muted}" font-family="${palette.font}" font-size="14" font-weight="600">POLITENESS &amp; TONE</text>
  <text x="448" y="474" fill="${palette.accent}" font-family="${palette.font}" font-size="42" font-weight="800">${period.tone.politenessScore}/100</text>
  <text x="448" y="508" fill="${palette.muted}" font-family="${palette.font}" font-size="15">${escapeXml(period.tone.promptingStyle)} · ${period.tone.pleaseCount + period.tone.thanksCount} please/thanks</text>

  <rect x="784" y="384" width="352" height="148" rx="18" fill="${palette.card}" stroke="${palette.border}" />
  <text x="808" y="422" fill="${palette.muted}" font-family="${palette.font}" font-size="14" font-weight="600">CHRONOTYPE &amp; TOOLS</text>
  <text x="808" y="470" fill="${palette.accent2}" font-family="${palette.font}" font-size="26" font-weight="800">${escapeXml(truncate(period.chronotypeBadge, 24))}</text>
  <text x="808" y="508" fill="${palette.muted}" font-family="${palette.font}" font-size="15">Peak ${escapeXml(period.peakHourLabel)} · ${period.longestStreakDays}d streak · ${escapeXml(period.toolPersonalityTitle)}</text>

  <!-- Footer -->
  <text x="64" y="592" fill="${palette.muted}" font-family="${palette.font}" font-size="16">npx ai-wrapped · 100% local &amp; privacy-first</text>
  <text x="1136" y="592" text-anchor="end" fill="${palette.muted}" font-family="${palette.font}" font-size="16">${period.totalSessions} sessions · ${period.totalPrompts} prompts</text>
</svg>`;

  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  triggerDownload(blob, `ai-wrapped-${period.id}-${theme}.svg`);
}

function sanitizeReportForExport(report: WrappedReport, anonymize: boolean): WrappedReport {
  if (!anonymize) return report;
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

/**
 * Generates a 100% self-contained single-file HTML replay right from the running page.
 * Respects the current NDA anonymization setting so real repo names never leak into shared HTML.
 */
export function exportStandaloneHtml(report: WrappedReport, periodId: string, anonymize: boolean): void {
  const safeReport = sanitizeReportForExport(report, anonymize);
  safeReport.defaultPeriodId = periodId;
  const serialized = JSON.stringify(safeReport).replace(/<\/script/gi, '<\\/script');

  const docClone = document.documentElement.cloneNode(true) as HTMLElement;
  const rootEl = docClone.querySelector('#root');
  if (rootEl) rootEl.innerHTML = '';

  const dataScript = docClone.querySelector('#ai-wrapped-data');
  if (dataScript) {
    dataScript.textContent = `window.__AI_WRAPPED_DATA__ = ${serialized};`;
  } else {
    const head = docClone.querySelector('head');
    if (head) {
      const s = document.createElement('script');
      s.id = 'ai-wrapped-data';
      s.textContent = `window.__AI_WRAPPED_DATA__ = ${serialized};`;
      head.appendChild(s);
    }
  }

  const html = `<!doctype html>\n${docClone.outerHTML}`;
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  triggerDownload(blob, `ai-wrapped-${periodId}${anonymize ? '-anon' : ''}.html`);
}
