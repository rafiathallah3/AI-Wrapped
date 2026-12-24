import { createServer, type Server } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import type { WrappedReport } from '@ai-wrapped/core';

const __dirname = dirname(fileURLToPath(import.meta.url));

export async function loadWebTemplateHtml(): Promise<string> {
  // Prefer copied dist/web/index.html (published CLI layout), fallback to workspace packages/web/dist/index.html
  const candidates = [
    join(__dirname, 'web', 'index.html'),
    join(__dirname, '..', '..', 'web', 'dist', 'index.html'),
  ];
  for (const candidate of candidates) {
    try {
      return await readFile(candidate, 'utf8');
    } catch {
      // try next
    }
  }
  throw new Error('Built web replay bundle not found. Run `npm run build` first.');
}

export function injectReportIntoHtml(templateHtml: string, report: WrappedReport): string {
  const safeJson = JSON.stringify(report).replace(/<\/script/gi, '<\\/script');
  const scriptPayload = `window.__AI_WRAPPED_DATA__ = ${safeJson};`;

  if (templateHtml.includes('// __AI_WRAPPED_DATA_INJECTION__')) {
    return templateHtml.replace('// __AI_WRAPPED_DATA_INJECTION__', scriptPayload);
  }
  return templateHtml.replace(
    '</head>',
    `<script id="ai-wrapped-data">${scriptPayload}</script>\n</head>`,
  );
}

export function startLocalReplayServer(
  htmlContent: string,
  port = 0,
): Promise<{ url: string; server: Server; close: () => Promise<void> }> {
  return new Promise((resolve, reject) => {
    const server = createServer((req, res) => {
      if (req.url === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
        return;
      }
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(htmlContent);
    });

    server.on('error', reject);
    // Strictly bind to loopback so local AI usage stats are never exposed to LAN
    server.listen(port, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        reject(new Error('Failed to bind local server port'));
        return;
      }
      const url = `http://127.0.0.1:${addr.port}`;
      resolve({
        url,
        server,
        close: () =>
          new Promise<void>((resClose) => {
            server.close(() => resClose());
          }),
      });
    });
  });
}

export function openInBrowser(url: string): void {
  const platform = process.platform;
  let cmd = 'xdg-open';
  let args = [url];

  if (platform === 'darwin') {
    cmd = 'open';
  } else if (platform === 'win32') {
    cmd = 'cmd';
    args = ['/c', 'start', '', url];
  }

  try {
    const child = spawn(cmd, args, { detached: true, stdio: 'ignore' });
    child.unref();
  } catch {
    // User can open URL manually from terminal output
  }
}
