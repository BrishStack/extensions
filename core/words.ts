// Short words such as `bs-card`, which are written out as code.
import type { Guide, Needed } from './guides.ts';
import { templatesIn } from './templates.ts';

export interface Word {
  word: string;
  about: string;
  /** With `$1` where something is to be filled in, as VS Code has it. */
  code: string;
  imports: Needed[];
}

/** Both packages have a dialog. */
export const wordOf = ({ from, slug }: Guide): string => `bs-${slug}${from === 'primitives' ? '-primitive' : ''}`;

/** Where the word begins that is being typed, or null. */
export function wordAt(text: string, offset: number): number | null {
  const line = text.slice(text.lastIndexOf('\n', offset - 1) + 1, offset).slice(-1000);
  const word = /(?:^|[\s>(){}[;,=])(bs-[\w-]{0,100})$/.exec(line)?.[1];
  if (!word) return null;
  const before = line.slice(0, -word.length);
  // In a list of classes, a text or a comment.
  if (/(?:^|\s)\/\//.test(before) || ['"', "'"].some((quote) => before.split(quote).length % 2 === 0)) return null;
  const inside = templatesIn(text).findLast(({ start, end }) => start <= offset && offset <= end);
  if (inside && !inside.slots.some(({ start, end }) => start < offset && offset < end)) return null;
  return offset - word.length;
}

const from = (source: string, name: string): Needed[] => [{ source, names: [{ name, local: name }] }];
const js = (name: string) => from('@brishstack/js', name);

const ANYWHERE: Word[] = [
  {
    word: 'bs-signal',
    about: 'A value that changes',
    code: 'const [${1:value}, ${2:setValue}] = signal(${3:0});',
    imports: js('signal'),
  },
  {
    word: 'bs-memo',
    about: 'A value worked out from others',
    code: 'const ${1:name} = memo(() => ${2:value});',
    imports: js('memo'),
  },
  {
    word: 'bs-effect',
    about: 'Runs again when what it reads changes',
    code: 'effect(() => {\n  $0\n});',
    imports: js('effect'),
  },
  {
    word: 'bs-resource',
    about: 'A value that is loaded',
    code: 'const [${1:data}] = resource(${2:load});',
    imports: from('@brishstack/js/async', 'resource'),
  },
];
const WITH_JSX: Word[] = [
  {
    word: 'bs-component',
    about: 'A component',
    code: 'export function ${1:Name}() {\n  return (\n    <div>\n      $0\n    </div>\n  );\n}',
    imports: [],
  },
  {
    word: 'bs-for',
    about: 'Something for each of a list',
    code: '<For each={${1:items}()}>{(${2:item}) => <li>{${3:item}}</li>}</For>',
    imports: js('For'),
  },
  {
    word: 'bs-show',
    about: 'Something that is there or not',
    code: '<Show when={${1:ready}()}>\n  <p>$0</p>\n</Show>',
    imports: js('Show'),
  },
];
const WITHOUT_JSX: Word[] = [
  {
    word: 'bs-component',
    about: 'A component',
    code: 'export function ${1:Name}() {\n  return html`\n    <div>$0</div>\n  `;\n}',
    imports: from('@brishstack/web/html', 'html'),
  },
];

/** Those of `js`, for a language of VS Code. */
export const words = (language: string): Word[] => [
  ...ANYWHERE,
  ...(language.endsWith('react') ? WITH_JSX : WITHOUT_JSX),
];
