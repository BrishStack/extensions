// The guide of a component, or of a name of the editor, when pointing at it, and the command that inserts a block.
import { join } from 'node:path';
import * as vscode from 'vscode';
import { addressOf, componentAt, type From, fit, type Guide } from '../../core/guides.ts';
import type { Project } from '../../core/project.ts';
import type { FindProject } from './help.ts';
import { LONG, read } from './read.ts';

const KINDS: [From, string][] = [
  ['blocks', 'Parts of a page'],
  ['layouts', 'Page layouts'],
  ['ui', 'Components'],
  ['primitives', 'Components without a look'],
];
/** These can have markup in their code. */
export const WITH_MARKUP = ['javascript', 'javascriptreact', 'typescriptreact'];

let folder = '';
let kept: Guide[] | null = null;
/** Read when first asked for. */
const guides = (): Guide[] => {
  kept ??= JSON.parse(read(join(folder, 'dist/guides.json')) ?? '[]') as Guide[];
  return kept;
};

export function startGuides(context: vscode.ExtensionContext, findProject: FindProject): vscode.Disposable {
  folder = context.extensionPath;
  return vscode.languages.registerHoverProvider(
    [...WITH_MARKUP, 'typescript'].map((language) => ({ scheme: 'file', language })),
    {
      provideHover(document, position) {
        if (!findProject(document) || !vscode.workspace.getConfiguration('brishstack', document.uri).get('ui.enable'))
          return;
        const text = document.getText();
        const at = text.length <= LONG && componentAt(text, document.offsetAt(position));
        const guide = at && guides().find(({ from, slug }) => from === at.from && slug === at.slug);
        if (!guide) return;
        return new vscode.Hover(
          new vscode.MarkdownString(`${guide.about} [Guide of ${guide.title}](${addressOf(guide)})`),
          new vscode.Range(document.positionAt(at.start), document.positionAt(at.end)),
        );
      },
    },
  );
}

/** All that a project can use. */
export const blocksFor = (project: Project): Guide[] =>
  guides().filter(({ from, code }) => code && (from === 'primitives' ? project.primitives : project.ui));

/** Asks which one, unless it is named, such as `ui/card`. */
export async function insertBlock(editor: vscode.TextEditor, project: Project, named?: unknown): Promise<void> {
  const ready = blocksFor(project);
  const guide =
    typeof named === 'string'
      ? ready.find(({ from, slug }) => `${from}/${slug}` === named)
      : (
          await vscode.window.showQuickPick(
            KINDS.flatMap(([kind, label]) => {
              const found = ready.filter(({ from }) => from === kind);
              if (!found.length) return [];
              return [
                { label, kind: vscode.QuickPickItemKind.Separator, guide: undefined },
                ...found.map((each) => ({ label: each.title, ...(each.about && { detail: each.about }), guide: each })),
              ];
            }),
            { placeHolder: 'Which block?', matchOnDetail: true },
          )
        )?.guide;
  if (!guide) return;

  const { document, selection, options } = editor;
  const text = document.getText();
  const range = (start: number, end: number) => new vscode.Range(document.positionAt(start), document.positionAt(end));
  const tab = options.insertSpaces === false ? '\t' : ' '.repeat(Number(options.indentSize) || 2);
  const edits = WITH_MARKUP.includes(document.languageId)
    ? text.trim()
      ? fit(text, document.offsetAt(selection.start), document.offsetAt(selection.end), guide, tab)
      : document.languageId === 'typescriptreact'
        ? [{ start: 0, end: text.length, text: `${guide.code}\n` }]
        : null
    : null;
  if (edits) {
    await editor.edit((builder) => {
      for (const { start, end, text: added } of edits) builder.replace(range(start, end), added);
    });
    return;
  }
  // It has a state of its own, or would not fit in here.
  const own = await vscode.workspace.openTextDocument({ language: 'typescriptreact', content: `${guide.code}\n` });
  await vscode.window.showTextDocument(own);
}
