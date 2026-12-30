// A small file that VS Code loads, the help itself, which that one loads for a project that uses our packages, and the
// guides, which are read when first asked for.
import { statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { allGuides } from './guides.mts';

const path = (name) => fileURLToPath(new URL(name, import.meta.url));

await build({
  entryPoints: [path('src/extension.ts'), path('src/help.ts')],
  outdir: path('dist'),
  bundle: true,
  minify: true,
  platform: 'node',
  // Not the Node of this repository: the oldest VS Code in package.json runs extensions in its own Node 20.
  target: 'node20',
  format: 'cjs',
  external: ['vscode', './help.js'],
  logLevel: 'warning',
});

writeFileSync(path('dist/guides.json'), JSON.stringify(allGuides()));

// Just above the size of today, so a change that makes it bigger is a decision.
const limits = { 'extension.js': 4, 'help.js': 210, 'guides.json': 170 };
for (const [file, limit] of Object.entries(limits)) {
  const size = statSync(path(`dist/${file}`)).size / 1000;
  console.log(`${file}: ${size.toFixed(1)} kB of ${limit}`);
  if (size > limit) process.exitCode = 1;
}
