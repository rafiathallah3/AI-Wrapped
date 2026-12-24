import { copyFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const pkgRoot = join(__dirname, '..');
const repoRoot = join(pkgRoot, '..', '..');
const srcHtml = join(repoRoot, 'packages', 'web', 'dist', 'index.html');
const destDir = join(pkgRoot, 'dist', 'web');
const destHtml = join(destDir, 'index.html');

await mkdir(destDir, { recursive: true });
await copyFile(srcHtml, destHtml);
await copyFile(join(repoRoot, 'README.md'), join(pkgRoot, 'README.md'));
await copyFile(join(repoRoot, 'LICENSE'), join(pkgRoot, 'LICENSE'));
console.log(`Copied single-file web bundle -> ${destHtml}`);
