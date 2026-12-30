// Gives the answers of `core` to VS Code.
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { collectFiles, inlineImports } from '@brishstack/css/files';
import type { ClassColor } from '@brishstack/css/tooling';
import * as vscode from 'vscode';
import { toHex } from '../../core/color.ts';
import { createHelp, type Help } from '../../core/help.ts';
import { createIcons, type Icons, picture, type Variant } from '../../core/icons.ts';
import { isStylesheet, nearest, type Project } from '../../core/project.ts';
import { mistakesIn, type TemplateMistake } from '../../core/templates.ts';
import { insertBlock as insert, startGuides } from './guides.ts';
import { startPress } from './press.ts';
import { LONG, read } from './read.ts';
import { startRoutes } from './routes.ts';
import { startTemplates } from './templates.ts';
import { startWords } from './words.ts';

export type FindProject = (document: vscode.TextDocument) => Project | null;

const STYLES = new Set('.css .scss .sass .less .pcss'.split(' '));
const WAIT = 250;

let findProject: FindProject = () => null;
let refreshAll = () => {};

/** The stylesheets of a project, and the help that was made of each when it was first needed. */
interface Styles {
  /** All of them, whose classes are known. */
  texts: string[];
  /** Those that start our css, with their imports in them. */
  mains: Map<string, string>;
  helps: Map<string, Help>;
}
const styles = new Map<string, Styles>();
const iconSets = new Map<string, { icons: Icons; folder: string }>();

const setting = <T>(document: vscode.TextDocument, name: string): T | undefined =>
  vscode.workspace.getConfiguration('brishstack', document.uri).get<T>(name);

function readStyles(folder: string): Styles {
  const texts: string[] = [];
  const mains = new Map<string, string>();
  const imported = new Set<string>();
  for (const file of collectFiles(folder, STYLES)) {
    const text = read(file);
    if (text === null) continue;
    texts.push(text);
    if (!text.includes('@import')) continue;
    try {
      const { css, files } = inlineImports(text, file);
      for (const each of files) imported.add(each);
      if (isStylesheet(css)) mains.set(file, css);
    } catch {
      // One stylesheet that cannot be read must not take the help away.
    }
  }
  // One that is a part of another says only a part of the classes.
  for (const file of imported) if (mains.size > 1) mains.delete(file);
  return { texts, mains, helps: new Map() };
}

function helpFor(document: vscode.TextDocument): Help | null {
  const project = findProject(document);
  const enable = setting(document, 'css.enable');
  // A guide has a project for the help of press only.
  if (!project?.css || document.languageId === 'markdown' || enable === 'off' || (enable !== 'on' && project.tailwind))
    return null;
  if (document.getText().length > LONG) return null;
  let found = styles.get(project.folder);
  if (!found) styles.set(project.folder, (found = readStyles(project.folder)));
  const { texts, mains, helps } = found;
  const main = nearest(document.uri.fsPath, [...mains.keys()]) ?? '';
  let help = helps.get(main);
  if (!help) helps.set(main, (help = createHelp(mains.get(main), texts)));
  return help;
}

function iconsFor(document: vscode.TextDocument): { icons: Icons; folder: string } | null {
  const project = findProject(document);
  if (!project?.icons || !setting(document, 'icons.enable') || document.getText().length > LONG) return null;
  const known = iconSets.get(project.near);
  if (known) return known;
  for (let at = project.near; ; at = dirname(at)) {
    const folder = join(at, 'node_modules/@brishstack/icons/dist/svg');
    if (existsSync(join(folder, 'stroke'))) {
      const names = readdirSync(join(folder, 'stroke')).flatMap((file) => /^([\w-]+)\.svg$/.exec(file)?.[1] ?? []);
      const found = { icons: createIcons(names), folder };
      iconSets.set(project.near, found);
      return found;
    }
    // Not kept, as the packages may be installed a moment later.
    if (at === dirname(at)) return null;
  }
}

function drawn(folder: string, name: string, variant: Variant): vscode.MarkdownString | undefined {
  const { kind } = vscode.window.activeColorTheme;
  const dark = kind === vscode.ColorThemeKind.Dark || kind === vscode.ColorThemeKind.HighContrast;
  const svg = read(join(folder, variant, `${name}.svg`));
  return svg === null
    ? undefined
    : new vscode.MarkdownString(`![${name}](${picture(svg, dark ? '#e8e8e8' : '#222222', 64)})`);
}

const shown = ({ value, alpha }: ClassColor) =>
  alpha === 1 ? value : `color-mix(in srgb, ${value} ${alpha * 100}%, transparent)`;

export function start(context: vscode.ExtensionContext, languages: string[], find: FindProject): void {
  findProject = find;
  const selector = languages.map((language) => ({ scheme: 'file', language }));
  const range = (document: vscode.TextDocument, start: number, end: number) =>
    new vscode.Range(document.positionAt(start), document.positionAt(end));

  const classes: vscode.CompletionItemProvider = {
    provideCompletionItems(document, position) {
      const found = helpFor(document)?.complete(document.getText(), document.offsetAt(position));
      if (!found) return;
      const place = range(document, found.start, found.end);
      const items = found.items.map(({ label, kind, color }, i) => {
        const item = new vscode.CompletionItem(
          label,
          color
            ? vscode.CompletionItemKind.Color
            : kind === 'variant'
              ? vscode.CompletionItemKind.Module
              : kind === 'component'
                ? vscode.CompletionItemKind.Class
                : vscode.CompletionItemKind.Constant,
        );
        item.range = place;
        item.sortText = String(i).padStart(4, '0');
        // What comes after a variant is asked for at once.
        if (kind === 'variant') item.command = { command: 'editor.action.triggerSuggest', title: '' };
        else if (color) item.detail = shown({ ...color, value: toHex(color.value) });
        return item;
      });
      return new vscode.CompletionList(items, true);
    },
  };

  const iconNames: vscode.CompletionItemProvider = {
    provideCompletionItems(document, position) {
      const set = iconsFor(document);
      const typed = set?.icons.typedAt(document.getText(), document.offsetAt(position));
      if (!set || !typed) return;
      return set.icons.names.map((name) => {
        const item: vscode.CompletionItem & { variant?: Variant; folder?: string } = new vscode.CompletionItem(
          name,
          vscode.CompletionItemKind.Value,
        );
        item.range = range(document, typed.start, typed.end);
        item.variant = typed.variant;
        item.folder = set.folder;
        return item;
      });
    },
    // The picture is read when its line is chosen, not 300 at once.
    resolveCompletionItem(item: vscode.CompletionItem & { variant?: Variant; folder?: string }) {
      const documentation = item.folder && item.variant && drawn(item.folder, item.label as string, item.variant);
      if (documentation) item.documentation = documentation;
      return item;
    },
  };

  const hover: vscode.HoverProvider = {
    provideHover(document, position) {
      const text = document.getText();
      const offset = document.offsetAt(position);
      const set = iconsFor(document);
      const icon = set?.icons.at(text, offset);
      const image = set && icon && drawn(set.folder, icon.name, icon.variant);
      if (image) return new vscode.Hover(image, range(document, icon.start, icon.end));
      const found = helpFor(document)?.hover(text, offset);
      if (!found) return;
      return new vscode.Hover(
        new vscode.MarkdownString().appendCodeblock(found.css, 'css'),
        range(document, found.start, found.start + found.name.length),
      );
    },
  };

  const fixes: vscode.CodeActionProvider = {
    provideCodeActions(document, chosen, { diagnostics }) {
      const ours = diagnostics.filter(({ source }) => source === 'BrishStack');
      if (!ours.length) return;
      return (helpFor(document)?.mistakes(document.getText()) ?? []).flatMap(({ start, end, suggestion }) => {
        const place = range(document, start, end);
        if (!place.intersection(chosen)) return [];
        const action = new vscode.CodeAction(`Change to "${suggestion}"`, vscode.CodeActionKind.QuickFix);
        action.edit = new vscode.WorkspaceEdit();
        action.edit.replace(document.uri, place, suggestion);
        action.diagnostics = ours.filter((each) => each.range.isEqual(place));
        action.isPreferred = true;
        return action;
      });
    },
  };

  const mistakes = vscode.languages.createDiagnosticCollection('brishstack');
  const square = vscode.window.createTextEditorDecorationType({
    before: { width: '0.7em', height: '0.7em', contentText: ' ', margin: '0 0.2em 0 0', border: '1px solid #8888' },
    rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
  });

  /** The lines and squares of an editor that is seen. */
  const draw = (editor: vscode.TextEditor) => {
    const { document } = editor;
    const text = document.getText();
    const help = helpFor(document);
    const found: TemplateMistake[] = help && setting(document, 'css.mistakes') ? help.mistakes(text) : [];
    if (text.length <= LONG && findProject(document)?.js && setting(document, 'js.enable'))
      found.push(...mistakesIn(text));
    mistakes.set(
      document.uri,
      found.map(({ start, end, message }) => {
        const each = new vscode.Diagnostic(range(document, start, end), message, vscode.DiagnosticSeverity.Warning);
        each.source = 'BrishStack';
        return each;
      }),
    );
    const colors = help && setting(document, 'css.colors') ? help.colors(text) : [];
    editor.setDecorations(
      square,
      colors.map(({ start, end, color }) => ({
        range: range(document, start, end),
        renderOptions: { before: { backgroundColor: shown(color) } },
      })),
    );
  };

  const waiting = new Map<vscode.TextDocument, NodeJS.Timeout>();
  const drawSoon = (document: vscode.TextDocument) => {
    if (!languages.includes(document.languageId)) return;
    clearTimeout(waiting.get(document));
    waiting.set(
      document,
      setTimeout(() => {
        waiting.delete(document);
        for (const editor of vscode.window.visibleTextEditors) if (editor.document === document) draw(editor);
      }, WAIT),
    );
  };
  const drawAll = () => {
    for (const { document } of vscode.window.visibleTextEditors) drawSoon(document);
  };
  refreshAll = () => {
    styles.clear();
    iconSets.clear();
    drawAll();
  };

  const watcher = vscode.workspace.createFileSystemWatcher('**/*.{css,scss,sass,less,pcss}');
  const changed = ({ fsPath }: vscode.Uri) => {
    if (/[\\/](?:node_modules|dist|\.git)[\\/]/.test(fsPath)) return;
    // The next question reads them again. Many files may change at once, as with a change of branch.
    styles.clear();
    drawAll();
  };

  context.subscriptions.push(
    vscode.languages.registerCompletionItemProvider(selector, classes, '"', "'", '`', ' ', ':', '-', '/', '.', '['),
    vscode.languages.registerCompletionItemProvider(selector, iconNames, '"', "'"),
    vscode.languages.registerHoverProvider(selector, hover),
    vscode.languages.registerCodeActionsProvider(selector, fixes, {
      providedCodeActionKinds: [vscode.CodeActionKind.QuickFix],
    }),
    ...startTemplates(find),
    startGuides(context, find),
    startWords(find),
    startRoutes(find),
    ...startPress(find),
    mistakes,
    square,
    watcher,
    watcher.onDidChange(changed),
    watcher.onDidCreate(changed),
    watcher.onDidDelete(changed),
    vscode.window.onDidChangeVisibleTextEditors(drawAll),
    vscode.workspace.onDidChangeTextDocument(({ document }) => drawSoon(document)),
    vscode.workspace.onDidCloseTextDocument(({ uri }) => mistakes.delete(uri)),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('brishstack')) drawAll();
    }),
    { dispose: () => waiting.forEach(clearTimeout) },
  );
  drawAll();
}

/** What is known of the projects may not be right any more. */
export const refresh = (): void => refreshAll();

export const usesUi = (document: vscode.TextDocument): boolean => {
  const project = findProject(document);
  return document.languageId !== 'markdown' && !!(project?.ui || project?.primitives);
};

export const insertBlock = async (editor: vscode.TextEditor, named?: unknown): Promise<void> => {
  const project = findProject(editor.document);
  if (project) await insert(editor, project, named);
};

/** Sorts the lists that are selected, or all of the file when nothing is. */
export async function sortClasses(editor: vscode.TextEditor): Promise<void> {
  const { document, selections } = editor;
  const text = document.getText();
  const chosen = selections.filter(({ isEmpty }) => !isEmpty);
  const help = helpFor(document);
  if (!help) return;
  const parts = chosen.length
    ? chosen.flatMap(({ start, end }) => help.sort(text, document.offsetAt(start), document.offsetAt(end)))
    : help.sort(text);
  const edits = new Map(parts.map((each) => [each.start, each]));
  await editor.edit((builder) => {
    for (const { start, end, text: sorted } of edits.values())
      builder.replace(new vscode.Range(document.positionAt(start), document.positionAt(end)), sorted);
  });
}
