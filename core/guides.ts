// The guides of `ui`, `primitives` and `editor`: which one belongs to a name, and the examples of the first two as blocks
// to insert.

type Package = 'ui' | 'primitives' | 'editor';
export type From = Package | 'blocks' | 'layouts';

export interface Guide {
  from: From;
  slug: string;
  title: string;
  /** One sentence, or empty. */
  about: string;
  /** The first example, a whole file. Empty when there is none. */
  code: string;
}

interface Edit {
  start: number;
  end: number;
  text: string;
}

const EXAMPLE = /^```tsx live[^\n]*\n([\s\S]*?)\n```$/m;

/** Reads the Markdown of a component's guide. */
export function guideOf(from: From, slug: string, markdown: string): Guide {
  const [, title = '', about = ''] = /^# (.+)\n\n(.+)/.exec(markdown) ?? [];
  const plain = about.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replaceAll('`', '');
  const code = EXAMPLE.exec(markdown)?.[1] ?? '';
  return { from, slug, title, about: /^.*?[.:](?=\s|$)/.exec(plain)?.[0].replace(/:$/, '.') ?? plain, code };
}

/** Reads a page that has one example under each heading. */
export const blocksOf = (from: From, markdown: string): Guide[] =>
  markdown
    .split(/^## /m)
    .slice(1)
    .flatMap((part) => {
      const title = part.slice(0, part.indexOf('\n'));
      const code = EXAMPLE.exec(part)?.[1];
      return code ? [{ from, slug: title.toLowerCase().replace(/\W+/g, '-'), title, about: '', code }] : [];
    });

export const addressOf = ({ from, slug }: { from: From; slug: string }): string =>
  `https://${from === 'blocks' || from === 'layouts' ? 'ui' : from}.brishstack.com/docs/${slug}`;

interface Import extends Needed {
  /** What stands before the address, without comments. */
  clause: string;
  /** The names in braces, without those of types. */
  names: { name: string; local: string }[];
  source: string;
  /** Where another name can be added, or null when it cannot. */
  add: number | null;
}

const GAP = /#![^\n]*|\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\//y;
const DIRECTIVE = /(['"])[^'"\n]*\1[ \t]*;?/y;
const IMPORT = /import\b(?!\s*[(.])/y;
/** In steps, as one pattern for all could read a comment in very many ways. */
const CLAUSE = /[^'"/;=(]+|\/\/[^\n]*|\/\*[\s\S]*?\*\//y;
const ADDRESS = /(['"])([^'"\n]+)\1(?:\s*(?:with|assert)\s*\{[^}]*\})?[ \t]*;?/y;
const COMMENTS = /\/\/[^\n]*|\/\*[\s\S]*?\*\//g;

/** Reads the imports at the top of a file, up to the first other code. `end` is where another one can stand. */
function readTop(text: string): { imports: Import[]; end: number } {
  const imports: Import[] = [];
  let end = 0;
  let at = 0;
  const next = (pattern: RegExp) => {
    pattern.lastIndex = at;
    const found = pattern.exec(text);
    if (found) at = pattern.lastIndex;
    return found;
  };
  for (;;) {
    const start = at;
    const gap = next(GAP);
    if (gap) {
      // These work only above all code.
      if (/^(?:#!|\/[/*]+\s*@(?:ts-|jsx))/.test(gap[0])) end = at;
      continue;
    }
    if (!imports.length && next(DIRECTIVE)) {
      end = at;
      continue;
    }
    if (!next(IMPORT)) return { imports, end };
    while (next(CLAUSE));
    const raw = text.slice(start + 'import'.length, at);
    const source = next(ADDRESS)?.[2];
    if (!source) return { imports, end };
    end = at;
    const clause = raw.replace(COMMENTS, ' ');
    const list = /^\s*type\b(?!\s*,)/.test(clause) ? undefined : /\{([^{}]*)\}/.exec(clause)?.[1];
    const names = (list ?? '').split(',').flatMap((each) => {
      const words = each.trim().split(/\s+/);
      const [name, as, local] = words;
      if (name && words.length === 1) return [{ name, local: name }];
      return name && as === 'as' && local && words.length === 3 ? [{ name, local }] : [];
    });
    const before = list !== undefined && clause === raw ? raw.slice(0, raw.indexOf('}')).trimEnd() : null;
    imports.push({
      clause,
      names,
      source,
      add: before === null ? null : start + 'import'.length + before.replace(/,$/, '').length,
    });
  }
}

const OURS = /^@brishstack\/(ui|primitives|editor)(?:\/([\w-]+))?$/;

/** Names that are not the name of their guide. */
const PARTS: Record<string, string> = {
  'direction-provider': 'direction',
  toaster: 'toast',
  virtualizer: 'virtual-list',
  'range-calendar': 'calendar',
};

/** What the editor has besides its commands, and the guide that tells about it. Null: no guide fits in one sentence. */
const EDITOR: Record<string, string | null> = {
  createEditor: 'plain-page',
  mountEditor: 'plain-page',
  block: 'own-blocks',
  mark: 'own-blocks',
  BlockProps: 'own-blocks',
  BlockKind: 'own-blocks',
  MarkKind: 'own-blocks',
  Shape: 'own-blocks',
  DataOf: 'own-blocks',
  Block: 'document',
  EditorDocument: 'document',
  Mark: 'document',
  renderHtml: 'server',
  checkDocument: 'server',
  CheckOptions: 'server',
  Problem: 'server',
  isSafeAddress: 'server',
  Upload: 'files',
  Uploaded: 'files',
  Site: 'files',
  SITES: 'files',
  LABELS: null,
  Labels: null,
};
/** `<Editor>` is told about in the guide of its library. */
function editorGuide(name: string, path: string | undefined): string | null {
  if (path === 'ime') return null;
  if (name === 'Editor' || name === 'EditorProps')
    return path === 'core' || path === 'dom' ? 'plain-page' : (path ?? 'brishstack');
  return Object.hasOwn(EDITOR, name) ? (EDITOR[name] as string | null) : 'commands';
}

/** The component whose name is at a place, by where the file has it from. */
export function componentAt(
  text: string,
  offset: number,
): { from: Package; slug: string; start: number; end: number } | null {
  if (!text.includes('@brishstack/')) return null;
  // `Card.Title` as a whole.
  const start = offset - (/[\w$.]{0,200}$/.exec(text.slice(Math.max(0, offset - 200), offset))?.[0].length ?? 0);
  const path = /^[\w$]+(?:\.[\w$]+)*/.exec(text.slice(start, start + 400))?.[0];
  // Not a word in a sentence or a comment. A lone word after a comma in one is taken for code.
  const before = text.slice(Math.max(0, start - 200), start);
  if (!path || !/(?:[<{(,=:?&|[]|<\/|=>|\breturn)\s*$/.test(before) || /(?:^|\s)\/\/[^\n]*$/.test(before)) return null;
  const local = path.split('.')[0];
  for (const { names, source } of readTop(text).imports) {
    const [, from, slug] = OURS.exec(source) ?? [];
    const name = from && names.find((each) => each.local === local)?.name;
    if (!name) continue;
    const end = start + path.length;
    if (from === 'editor') {
      const guide = editorGuide(name, slug);
      return guide ? { from, slug: guide, start, end } : null;
    }
    const own = name
      .replace(/^create(?=[A-Z])/, '')
      .replace(/(?<=[a-z\d])(?=[A-Z])/g, '-')
      .toLowerCase();
    return { from: from as Package, slug: slug ?? PARTS[own] ?? own, start, end };
  }
  return null;
}

/** Whether a name from one address is the same as from the other: a package has all of its parts at its own address too. */
const same = (a: string, b: string) => a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`);

export interface Needed {
  names: { name: string; local: string; type?: boolean }[];
  source: string;
}

/**
 * The changes that import what is not there yet, for code at a place. Null when a name may mean something else in this
 * file, or the place is among the imports. With `sure` only a name that is declared counts, not one that is just used.
 */
export function importsFor(text: string, start: number, needed: Needed[], sure = false): Edit[] | null {
  const there = readTop(text);
  if (start < there.end) return null;
  const below = text.slice(there.end);
  const edits: Edit[] = [];
  let added = '';
  for (const { names, source } of needed) {
    const missing: string[] = [];
    const onlyTypes = names.every(({ type }) => type);
    for (const { name, local, type } of names) {
      if (there.imports.some((each) => same(each.source, source) && each.names.some((other) => other.local === local)))
        continue;
      const word = new RegExp(`\\b${local}\\b`);
      if (type && there.imports.some((each) => same(each.source, source) && word.test(each.clause))) continue;
      // Any place where it could get its meaning. A text such as "Card, box" is taken for one too, which does no harm.
      const given = sure
        ? new RegExp(
            `\\b(?:const|let|var|function|class|enum|namespace|import)\\s{1,99}(?:[{[][^=;]{0,500}[\\s,{[:])?${local}\\b`,
          )
        : new RegExp(
            `\\b(?:const|let|var|function|class|enum|namespace|import|as)\\s{1,99}${local}\\b|(?<![\\w$.<'"/])${local}\\s{0,99}[,}=\\]:)(]`,
          );
      if (there.imports.some(({ clause }) => word.test(clause)) || given.test(below)) return null;
      missing.push(`${type && !onlyTypes ? 'type ' : ''}${name === local ? name : `${name} as ${local}`}`);
    }
    if (!missing.length) continue;
    const list = missing.join(', ');
    const open = there.imports.find((each) => each.add !== null && each.source === source);
    if (open?.add) {
      const more = onlyTypes ? missing.map((each) => `type ${each}`).join(', ') : list;
      edits.push({ start: open.add, end: open.add, text: open.names.length ? `, ${more}` : ` ${more} ` });
    } else added += `import ${onlyTypes ? 'type ' : ''}{ ${list} } from '${source}';\n`;
  }
  if (added) {
    // After the end of its line, with a comment that may be there.
    const line = there.end ? /^[ \t]*(?:\/\/[^\r\n]*)?(\r?\n|$)/.exec(below) : [''];
    const place = there.end + (line?.[0]?.length ?? 0);
    const own = there.end > 0 && !line?.[1];
    const space = !there.imports.length && text.slice(place).trim() ? '\n' : '';
    if (start < place) return null;
    edits.push({ start: place, end: place, text: (own ? '\n' : '') + added + space });
  }
  return edits;
}

/**
 * What to change so that the example stands at a place, with its imports. Null when it cannot: it has a state of its
 * own, or its imports do not fit in.
 */
export function fit(text: string, start: number, end: number, { code }: Guide, tab = '  '): Edit[] | null {
  const { imports, end: top } = readTop(code);
  const rest = code.slice(top).trim();
  const [, lines, line] = /^export default \(\) => (?:\(\n([\s\S]*)\n\)|(<.*>));$/.exec(rest) ?? [];
  const markup = lines?.replace(/^ {2}/gm, '') ?? line;
  if (!markup) return null;

  const edits = importsFor(text, start, imports);
  if (!edits) return null;
  const indent = /^[ \t]*/.exec(text.slice(text.lastIndexOf('\n', start - 1) + 1, start))?.[0] ?? '';
  const fitted = markup
    .replace(/^(?: {2})+/gm, (spaces) => tab.repeat(spaces.length / 2))
    .replace(/\n(?=.)/g, `\n${indent}`);
  return [...edits, { start, end, text: fitted }];
}
