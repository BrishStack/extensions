// Suggests the short words of `core/words.ts`: `bss` and the like, and all of them once `bs-` is typed.
import * as vscode from 'vscode';
import { importsFor } from '../../core/guides.ts';
import { templatesIn } from '../../core/templates.ts';
import { nameOf, wordAt, wordOf, words } from '../../core/words.ts';
import { blocksFor, WITH_MARKUP } from './guides.ts';
import type { FindProject } from './help.ts';
import { LONG } from './read.ts';

export function startWords(findProject: FindProject): vscode.Disposable {
  return vscode.languages.registerCompletionItemProvider(
    [...WITH_MARKUP, 'typescript'].map((language) => ({ scheme: 'file', language })),
    {
      provideCompletionItems(document, position) {
        const project = findProject(document);
        if (!project || !vscode.workspace.getConfiguration('brishstack', document.uri).get('words.enable')) return;
        const text = document.getText();
        const start = text.length <= LONG ? wordAt(text, document.offsetAt(position)) : null;
        if (start === null) return;
        const typed = text.slice(start, document.offsetAt(position)).toLowerCase();
        // One letter is no wish for these yet. An answer that is never shown makes VS Code ask again at the next one.
        if (typed === 'b') {
          const unseen = new vscode.CompletionItem('bs', vscode.CompletionItemKind.Snippet);
          unseen.filterText = '\0';
          unseen.range = new vscode.Range(document.positionAt(start), position);
          return new vscode.CompletionList([unseen], true);
        }
        const make = (word: string, about: string) => {
          const item = new vscode.CompletionItem(word, vscode.CompletionItemKind.Snippet);
          item.range = new vscode.Range(document.positionAt(start), position);
          item.detail = about;
          // As good a match as that of Emmet, which makes a tag of any word, and before it.
          item.filterText = typed;
          return item;
        };
        // Two letters may be a name of the project: then ours come after it.
        const first = typed === 'bs';
        const long = typed.startsWith('bs-');
        const ofJs = (project.js ? words(document.languageId, nameOf(document.uri.fsPath)) : [])
          .filter(
            ({ short, imports }) =>
              (long || short.startsWith(typed)) &&
              imports.every(
                ({ source }) =>
                  (source !== '@brishstack/store' || project.store) &&
                  (source !== '@brishstack/router' || project.router),
              ),
          )
          .map(({ word, short, about, code, imports }) => {
            const edits = importsFor(text, start, imports, true);
            const item = make(long ? word : short, long ? `${about} (${short})` : about);
            if (!edits) item.detail += '. Without its import, as the name is taken here';
            if (first) item.filterText = short;
            item.insertText = new vscode.SnippetString(code);
            item.additionalTextEdits = (edits ?? []).map((edit) =>
              vscode.TextEdit.insert(document.positionAt(edit.start), edit.text),
            );
            return item;
          });
        // A program with `html` templates has no JSX.
        const withBlocks = long && WITH_MARKUP.includes(document.languageId) && !templatesIn(text).length;
        const blocks = (withBlocks ? blocksFor(project) : []).map((guide) => {
          const item = make(wordOf(guide), guide.about || guide.title);
          // The word goes, and the command puts the block in its place.
          item.insertText = '';
          item.command = {
            command: 'brishstack.insertBlock',
            title: 'Insert a Block',
            arguments: [`${guide.from}/${guide.slug}`],
          };
          return item;
        });
        // The whole word first, then those that begin with it, then those that have it.
        const all = long
          ? [...ofJs, ...blocks].filter(({ label }) => (label as string).includes(typed.slice(3)))
          : ofJs.toSorted((a, b) => Number(b.label === typed) - Number(a.label === typed));
        const sorted = [true, false].flatMap((yes) =>
          all.filter((item) => (item.label as string).startsWith(typed) === yes),
        );
        sorted.forEach((item, i) => {
          item.sortText = `${first ? '~' : '!'}${String(i).padStart(3, '0')}`;
        });
        return new vscode.CompletionList(sorted, true);
      },
    },
    '-',
  );
}
