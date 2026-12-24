import { chmod } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const __dirname = dirname(fileURLToPath(import.meta.url));
const pkgRoot = join(__dirname, '..');
const outfile = join(pkgRoot, 'dist', 'index.js');

// Bundle @ai-wrapped/core into the CLI dist so npx ai-code-wrapped publishes as a single package 24/12/2026 18:38
await build({
  entryPoints: [join(pkgRoot, 'src', 'index.ts')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  outfile,
  external: ['commander', '@clack/prompts', 'picocolors', 'sql.js', 'node:*'],
});

await chmod(outfile, 0o755);
console.log(`Bundled CLI -> ${outfile}`);
