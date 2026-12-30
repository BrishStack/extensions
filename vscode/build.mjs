// Two files: a small one that VS Code loads, and the help itself, which that one loads for a project that uses our packages.
import { statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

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

// Just above the size of today, so a change that makes it bigger is a decision.
const limits = { 'extension.js': 4, 'help.js': 210 };
for (const [file, limit] of Object.entries(limits)) {
  const size = statSync(path(`dist/${file}`)).size / 1000;
  console.log(`${file}: ${size.toFixed(1)} kB of ${limit}`);
  if (size > limit) process.exitCode = 1;
}
