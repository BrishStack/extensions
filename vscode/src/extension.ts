// What VS Code loads. It only looks whether a project uses our packages, and loads the help when one does.
import { dirname, resolve } from 'node:path';
import * as vscode from 'vscode';
import { join, type Project, usesOf } from '../../core/project.ts';
import { read } from './read.ts';

const LANGUAGES = new Set(
  'html javascript javascriptreact typescript typescriptreact vue svelte astro php blade'.split(' '),
);
const projects = new Map<string, Project | null>();

/** The nearest folder above a file, inside the open folder, whose package.json has one of our packages. */
function projectOf(document: vscode.TextDocument): Project | null {
  const guide = document.languageId === 'markdown';
  if (document.uri.scheme !== 'file' || !(guide || LANGUAGES.has(document.languageId))) return null;
  const top = vscode.workspace.getWorkspaceFolder(document.uri)?.uri.fsPath;
  if (!top) return null;
  const search = (folder: string): Project | null => {
    const known = projects.get(folder);
    if (known !== undefined) return known;
    const text = read(resolve(folder, 'package.json'));
    const parent = dirname(folder);
    const above = folder === top || parent === folder ? null : search(parent);
    const found = join(text === null ? null : usesOf(text), folder, above);
    projects.set(folder, found);
    return found;
  };
  const project = search(dirname(document.uri.fsPath));
  // Markdown is for press only.
  return guide && !project?.press ? null : project;
}

export function activate(context: vscode.ExtensionContext): void {
  let help: typeof import('./help.ts') | null = null;
  const start = () => {
    if (help || !vscode.workspace.textDocuments.some(projectOf)) return;
    help = require('./help.js') as typeof import('./help.ts');
    help.start(context, [...LANGUAGES], projectOf);
  };
  const watcher = vscode.workspace.createFileSystemWatcher('**/package.json');
  const changed = (uri: vscode.Uri) => {
    if (/[\\/]node_modules[\\/]/.test(uri.fsPath)) return;
    projects.clear();
    help?.refresh();
    start();
  };
  context.subscriptions.push(
    watcher,
    watcher.onDidChange(changed),
    watcher.onDidCreate(changed),
    watcher.onDidDelete(changed),
    vscode.workspace.onDidOpenTextDocument(start),
    vscode.commands.registerCommand('brishstack.sortClasses', () => {
      const editor = vscode.window.activeTextEditor;
      if (editor && help) return help.sortClasses(editor);
    }),
    vscode.commands.registerCommand('brishstack.insertBlock', (named?: unknown) => {
      const editor = vscode.window.activeTextEditor;
      if (editor && help?.usesUi(editor.document)) return help.insertBlock(editor, named);
      vscode.window.showInformationMessage(
        'Open a file of a project that uses @brishstack/ui or @brishstack/primitives.',
      );
    }),
  );
  start();
}
