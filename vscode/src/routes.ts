// From a link of @brishstack/router to its page.
import { collectFiles } from '@brishstack/css/files';
import * as vscode from 'vscode';
import type { Project } from '../../core/project.ts';
import { linkAt, pick, type Route, routesIn } from '../../core/routes.ts';
import type { FindProject } from './help.ts';
import { LONG, read } from './read.ts';

const PROGRAMS = new Set('.tsx .ts .jsx .js .mts .mjs .vue .svelte'.split(' '));

/** Those of each file that has some. What is open counts as it is on the screen. */
// shortcut: reads the programs of the package again for each question; keep them when a big project feels slow.
function allRoutes({ near }: Project): { uri: vscode.Uri; text: string; routes: Route[] }[] {
  const open = new Map(vscode.workspace.textDocuments.map((document) => [document.uri.fsPath, document]));
  return collectFiles(near, PROGRAMS).flatMap((file) => {
    // Tests make routers of their own.
    if (/\.(?:test|spec)\.\w+$/.test(file)) return [];
    const text = open.get(file)?.getText() ?? read(file) ?? '';
    const routes = text.length <= LONG ? routesIn(text) : [];
    return routes.length ? [{ uri: vscode.Uri.file(file), text, routes }] : [];
  });
}

export function startRoutes(findProject: FindProject): vscode.Disposable {
  const languages = ['javascript', 'javascriptreact', 'typescript', 'typescriptreact', 'vue', 'svelte', 'html'];
  return vscode.languages.registerDefinitionProvider(
    languages.map((language) => ({ scheme: 'file', language })),
    {
      async provideDefinition(document, position, token) {
        const project = findProject(document);
        if (!project?.router || !vscode.workspace.getConfiguration('brishstack', document.uri).get('router.enable'))
          return;
        const link = linkAt(document.getText(), document.offsetAt(position));
        if (!link) return;
        const files = allRoutes(project);
        const originSelectionRange = new vscode.Range(document.positionAt(link.start), document.positionAt(link.end));
        const pages = pick(
          link.path,
          files.map(({ routes }) => routes),
        ).map(async ({ file, route }): Promise<vscode.LocationLink[]> => {
          const { uri } = files[file] as (typeof files)[number];
          const at = await vscode.workspace.openTextDocument(uri);
          if (route.page !== undefined && !token.isCancellationRequested) {
            // Whoever knows the language knows where that name comes from.
            const found = await vscode.commands.executeCommand<(vscode.Location | vscode.LocationLink)[]>(
              'vscode.executeDefinitionProvider',
              uri,
              at.positionAt(route.page),
            );
            if (found.length)
              return found.map((each) =>
                'targetUri' in each
                  ? { ...each, originSelectionRange }
                  : { targetUri: each.uri, targetRange: each.range, originSelectionRange },
              );
          }
          const targetRange = new vscode.Range(at.positionAt(route.start), at.positionAt(route.end));
          return [{ targetUri: uri, targetRange, originSelectionRange }];
        });
        return (await Promise.all(pages)).flat();
      },
    },
  );
}
