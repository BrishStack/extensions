// Help inside the `html` templates of js. Tags and attributes are asked of the HTML help that VS Code has itself.
import * as vscode from 'vscode';
import { attributes, eventName, htmlAt, usesOurs } from '../../core/templates.ts';
import type { FindProject } from './help.ts';
import { LONG } from './read.ts';

const LANGUAGES = ['javascript', 'javascriptreact', 'typescript', 'typescriptreact'];
const SCHEME = 'brishstack-html';
/** What `html` has besides the attributes of HTML, and what is written after the name. */
const OURS: [name: string, after: string, detail: string][] = [
  ['ref', '=\\${$0}', 'Gets the element'],
  ['classList', '=\\${{ $0 }}', 'Classes that are on or off'],
  ['on:', '$1=\\${$0}', 'An event by its exact name'],
  ['prop:', '$1=\\${$0}', 'Sets a property'],
  ['attr:', '$1=\\${$0}', 'Sets an attribute'],
  ['use:', '$1=\\${$0}', 'A function that gets the element'],
  ['...', '=\\${$0}', 'All that is in an object'],
];

export function startTemplates(findProject: FindProject): vscode.Disposable[] {
  const texts = new Map<string, string>();
  let count = 0;

  const completions: vscode.CompletionItemProvider = {
    async provideCompletionItems(document, position, token, { triggerCharacter }) {
      if (!findProject(document)?.js || !vscode.workspace.getConfiguration('brishstack', document.uri).get('js.enable'))
        return;
      const text = document.getText();
      if (text.length > LONG || !usesOurs(text)) return;
      const offset = document.offsetAt(position);
      const html = htmlAt(text, offset);
      if (html === null) return;
      // Without this the first question starts it, and gets an empty answer.
      await vscode.extensions.getExtension('vscode.html-language-features')?.activate();
      if (token.isCancellationRequested) return;
      // An address of its own for each question: VS Code keeps the text of one it has seen.
      const uri = vscode.Uri.from({ scheme: SCHEME, path: `/${++count}.html` });
      texts.set(uri.path, html);
      let items: vscode.CompletionItem[] = [];
      try {
        const list = await vscode.commands.executeCommand<vscode.CompletionList>(
          'vscode.executeCompletionItemProvider',
          uri,
          position,
          triggerCharacter,
        );
        // Without the words that happen to be in open files.
        items = list.items.filter(({ kind }) => kind !== undefined && kind !== vscode.CompletionItemKind.Text);
      } finally {
        texts.delete(uri.path);
      }
      const name = attributes(text, offset);
      if (!name || token.isCancellationRequested) return items;
      const range = new vscode.Range(document.positionAt(name.start), document.positionAt(name.end));
      const make = (label: string, after: string, kind: vscode.CompletionItemKind, detail = '') => {
        const item = new vscode.CompletionItem(label, kind);
        item.insertText = new vscode.SnippetString(name.given ? label + after.replace(/=.*/, '') : label + after);
        item.range = range;
        item.detail = detail;
        return item;
      };
      return [
        ...items.map((item) => {
          const label = typeof item.label === 'string' ? item.label : item.label.label;
          // From a text, an event would do nothing.
          return /^on[a-z]+$/.test(label) ? make(eventName(label), '=\\${$0}', vscode.CompletionItemKind.Event) : item;
        }),
        ...OURS.map(([label, after, detail]) => make(label, after, vscode.CompletionItemKind.Property, detail)),
      ];
    },
  };

  return [
    vscode.workspace.registerTextDocumentContentProvider(SCHEME, {
      provideTextDocumentContent: ({ path }) => texts.get(path) ?? '',
    }),
    vscode.languages.registerCompletionItemProvider(
      LANGUAGES.map((language) => ({ scheme: 'file', language })),
      completions,
      '<',
      '/',
      ' ',
      ':',
    ),
  ];
}
