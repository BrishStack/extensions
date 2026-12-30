// Finds the lists of classes in a file: HTML, JSX, the templates of our js, Vue, Svelte, PHP and the like.

export interface Place {
  start: number;
  end: number;
  /** Every word here is a class. In a string of a program it may be something else. */
  sure: boolean;
  /** The text goes on in a part that is only known when the page runs: `bg-${color}`. */
  cutStart: boolean;
  cutEnd: boolean;
}

export interface Word {
  name: string;
  start: number;
  sure: boolean;
}

const START = /(?<![\w.:-])(?:(?:class|className)\s*=\s*(?:["']|\$?\{)|(?:bx|variants|cx|clsx)\()/g;
const HOLES: [open: string, close: string][] = [
  ['<?', '?>'],
  ['<%', '%>'],
];
/** No list of classes is longer. It keeps a quote that is never closed from taking the whole file. */
const MAX = 5000;
/** A file with more lists that never end is broken, or made to be slow. */
const MAX_BROKEN = 100;

/** Reads a string up to its quote, and gives the place after it, or -1 when it does not end. */
function readString(text: string, from: number, quote: string, sure: boolean, limit: number, out: Place[]): number {
  let start = from;
  let cutStart = false;
  const add = (end: number, cutEnd: boolean) => {
    if (end > start || !cutStart) out.push({ start, end, sure, cutStart, cutEnd });
  };
  for (let i = from; i < limit; i++) {
    const c = text[i];
    if (c === quote) {
      add(i, false);
      return i + 1;
    }
    if (c === '\\') {
      i++;
      continue;
    }
    if (c === '\n' && !sure && quote !== '`') return -1;
    let after = -2;
    if (c === '$' && text[i + 1] === '{') after = readProgram(text, i + 2, '}', limit, out);
    // Svelte `{x}`, Vue and Blade `{{ x }}` and `{!! x !!}`, Twig `{% x %}`. No class has a brace.
    else if (sure && c === '{') after = readProgram(text, i + 1, '}', limit, out);
    else {
      const hole = HOLES.find(([open]) => text.startsWith(open, i));
      if (hole) {
        const end = text.slice(i, limit).indexOf(hole[1]);
        after = end < 0 ? -1 : i + end + 2;
      }
    }
    if (after === -2) continue;
    if (after < 0) return -1;
    add(i, true);
    start = after;
    cutStart = true;
    i = after - 1;
  }
  return -1;
}

/** Reads a part of a program up to `close`, for the strings in it. */
function readProgram(text: string, from: number, close: string, limit: number, out: Place[]): number {
  let depth = 0;
  for (let i = from; i < limit; i++) {
    const c = text[i] as string;
    if (depth === 0 && c === close) return i + 1;
    if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') depth--;
    else if (c === '"' || c === "'" || c === '`') {
      // `kind === 'cards'` compares, so that is no class.
      const compared = /[=!]=\s*$/.test(text.slice(Math.max(from, i - 6), i));
      i = readString(text, i + 1, c, false, limit, compared ? [] : out) - 1;
      if (i < 0) return -1;
    }
  }
  return -1;
}

/** The lists in the order of the file. */
export function placesIn(text: string): Place[] {
  if (last?.text === text) return last.places;
  const out: Place[] = [];
  let broken = 0;
  START.lastIndex = 0;
  for (let m = START.exec(text); m; m = START.exec(text)) {
    const from = m.index + m[0].length;
    const opening = m[0].at(-1) as string;
    const found: Place[] = [];
    const limit = Math.min(text.length, from + MAX);
    const end =
      opening === '"' || opening === "'"
        ? readString(text, from, opening, true, limit, found)
        : readProgram(text, from, opening === '{' ? '}' : ')', limit, found);
    if (end < 0) {
      if (++broken === MAX_BROKEN) break;
      continue;
    }
    // A quote among the classes: the markup is itself a string of a program, which goes on here.
    const odd = found.some(({ start, end, sure }) => sure && /["'`]/.test(withoutBrackets(text.slice(start, end))));
    out.push(...(odd ? found.map((place) => ({ ...place, sure: false })) : found));
    START.lastIndex = end;
  }
  out.sort((a, b) => a.start - b.start);
  last = { text, places: out };
  return out;
}

/** `content-['x']` has quotes of its own. */
const withoutBrackets = (list: string) => list.replace(/\[[^\s]*\]/g, '');

/** Suggestions, pointing and drawing ask about the same text one after another. */
let last: { text: string; places: Place[] } | null = null;

/** The lists that are whole, so their classes can change places. Blade has `@if($on) flex @endif` among them. */
export const classLists = (text: string): Place[] =>
  placesIn(text).filter(
    ({ start, end, sure, cutStart, cutEnd }) =>
      sure && !cutStart && !cutEnd && !/(?:^|\s)@(?:\w+\s*\(|end\w|else)/.test(text.slice(start, end)),
  );

export function wordsIn(text: string): Word[] {
  return placesIn(text).flatMap(({ start, end, sure, cutStart, cutEnd }) =>
    [...text.slice(start, end).matchAll(/\S+/g)].flatMap((m) => {
      const at = start + m.index;
      const cut = (cutStart && at === start) || (cutEnd && at + m[0].length === end);
      return cut ? [] : [{ name: m[0], start: at, sure }];
    }),
  );
}
