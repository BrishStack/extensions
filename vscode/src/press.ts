// Help in the guides of @brishstack/press.
import { statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import * as vscode from 'vscode';
import { complete, explain, fileAt, filesIn, isAddress, mistakes } from '../../core/press.ts';
import type { FindProject } from './help.ts';
import { LONG } from './read.ts';

const WAIT = 250;

export function startPress(findProject: FindProject): vscode.Disposable[] {
  const selector = { scheme: 'file', language: 'markdown' };
  const textOf = (document: vscode.TextDocument): string | null => {
    if (document.languageId !== 'markdown' || !findProject(document)?.press) return null;
    if (!vscode.workspace.getConfiguration('brishstack', document.uri).get('press.enable')) return null;
    const text = document.getText();
    return text.length <= LONG ? text : null;
  };
  const range = (document: vscode.TextDocument, { start, end }: { start: number; end: number }) =>
    new vscode.Range(document.positionAt(start), document.positionAt(end));
  /** `missing` when there is none, and nothing for an address: on Windows a look at one already signs in there. */
  const fileOf = (document: vscode.TextDocument, path: string): string | undefined => {
    if (isAddress(path)) return;
    const file = resolve(dirname(document.uri.fsPath), path);
    return statSync(file, { throwIfNoEntry: false })?.isFile() ? file : 'missing';
  };

  const completions: vscode.CompletionItemProvider = {
    provideCompletionItems(document, position) {
      const text = textOf(document);
      const found = text === null ? null : complete(text, document.offsetAt(position));
      return found?.items.map(({ label, insert, about }, i) => {
        const item = new vscode.CompletionItem(label, vscode.CompletionItemKind.Property);
        item.insertText = new vscode.SnippetString(insert);
        item.documentation = new vscode.MarkdownString(about);
        item.range = range(document, found);
        item.sortText = String(i).padStart(2, '0');
        return item;
      });
    },
  };
  const hover: vscode.HoverProvider = {
    provideHover(document, position) {
      const text = textOf(document);
      const found = text === null ? null : explain(text, document.offsetAt(position));
      return found && new vscode.Hover(new vscode.MarkdownString(found.text), range(document, found));
    },
  };
  const definition: vscode.DefinitionProvider = {
    provideDefinition(document, position) {
      const text = textOf(document);
      const found = text === null ? null : fileAt(text, document.offsetAt(position));
      const file = found && fileOf(document, found.path);
      if (!file || file === 'missing') return;
      const targetRange = new vscode.Range(0, 0, 0, 0);
      return [{ targetUri: vscode.Uri.file(file), targetRange, originSelectionRange: range(document, found) }];
    },
  };

  const wrong = vscode.languages.createDiagnosticCollection('brishstack-press');
  const draw = (document: vscode.TextDocument) => {
    const text = textOf(document);
    if (text === null) return wrong.delete(document.uri);
    const missing = filesIn(text).filter(({ path }) => fileOf(document, path) === 'missing');
    const all = [
      ...mistakes(text),
      ...missing.map((each) => ({ ...each, message: `There is no file "${each.path}".` })),
    ];
    wrong.set(
      document.uri,
      all.map((each) => {
        const mistake = new vscode.Diagnostic(range(document, each), each.message, vscode.DiagnosticSeverity.Warning);
        mistake.source = 'BrishStack';
        return mistake;
      }),
    );
  };
  let timer: NodeJS.Timeout | undefined;
  const drawSoon = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      for (const { document } of vscode.window.visibleTextEditors)
        if (document.languageId === 'markdown') draw(document);
    }, WAIT);
  };
  drawSoon();

  return [
    // In Markdown VS Code suggests nothing by itself, but for signs that are named here. Letters do not work.
    vscode.languages.registerCompletionItemProvider(selector, completions, ' '),
    vscode.languages.registerHoverProvider(selector, hover),
    vscode.languages.registerDefinitionProvider(selector, definition),
    wrong,
    vscode.window.onDidChangeVisibleTextEditors(drawSoon),
    vscode.workspace.onDidChangeTextDocument(({ document }) => {
      if (document.languageId === 'markdown') drawSoon();
    }),
    // The file that was missing, or package.json.
    vscode.workspace.onDidSaveTextDocument(drawSoon),
    vscode.workspace.onDidCloseTextDocument(({ uri }) => wrong.delete(uri)),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('brishstack')) drawSoon();
    }),
    { dispose: () => clearTimeout(timer) },
  ];
}
