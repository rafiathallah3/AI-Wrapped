import { copyFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const srcHtml = join(__dirname, '..', '..', 'web', 'dist', 'index.html');
const destDir = join(__dirname, '..', 'dist', 'web');
const destHtml = join(destDir, 'index.html');

await mkdir(destDir, { recursive: true });
await copyFile(srcHtml, destHtml);
console.log(`Copied single-file web bundle -> ${destHtml}`);
