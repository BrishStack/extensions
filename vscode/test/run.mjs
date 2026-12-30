// Opens a real VS Code with only this extension, and runs suite.cjs in it. VSCODE=path uses one that is installed.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runTests } from '@vscode/test-electron';

const path = (name) => fileURLToPath(new URL(name, import.meta.url));
// Short, as a Mac allows few letters for the address of a socket.
const data = mkdtempSync(join(tmpdir(), 'bs-'));
try {
  await runTests({
    ...(process.env.VSCODE && { vscodeExecutablePath: process.env.VSCODE }),
    extensionDevelopmentPath: path('..'),
    extensionTestsPath: path('suite.cjs'),
    launchArgs: [path('.'), `--user-data-dir=${data}`, '--disable-extensions', '--skip-welcome', '--disable-gpu'],
  });
} catch (error) {
  console.error(String(error));
  process.exitCode = 1;
} finally {
  rmSync(data, { recursive: true, force: true });
}
