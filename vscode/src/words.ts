// Suggests the short words of `core/words.ts` once `bs-` is typed.
import * as vscode from 'vscode';
import { importsFor } from '../../core/guides.ts';
import { wordAt, wordOf, words } from '../../core/words.ts';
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
        const make = (word: string, about: string) => {
          const item = new vscode.CompletionItem(word, vscode.CompletionItemKind.Snippet);
          item.range = new vscode.Range(document.positionAt(start), position);
          item.detail = about;
          // As good a match as that of Emmet, which makes a tag of any word, and before it.
          item.filterText = typed;
          return item;
        };
        const ofJs = (project.js ? words(document.languageId) : []).map(({ word, about, code, imports }) => {
          const item = make(word, about);
          item.insertText = new vscode.SnippetString(code);
          item.additionalTextEdits = (importsFor(text, start, imports) ?? []).map((edit) =>
            vscode.TextEdit.insert(document.positionAt(edit.start), edit.text),
          );
          return item;
        });
        const blocks = (WITH_MARKUP.includes(document.languageId) ? blocksFor(project) : []).map((guide) => {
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
        // Those that begin with it, then those that have it.
        const all = [...ofJs, ...blocks].filter(({ label }) => (label as string).includes(typed.slice(3)));
        const sorted = [true, false].flatMap((yes) =>
          all.filter((item) => (item.label as string).startsWith(typed) === yes),
        );
        sorted.forEach((item, i) => {
          item.sortText = `!${String(i).padStart(3, '0')}`;
        });
        return new vscode.CompletionList(sorted, true);
      },
    },
    '-',
  );
}
