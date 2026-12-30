// The help for the classes of one project: text and a place in, answers out.
import { type ClassColor, createTooling, type ProjectCompletion } from '@brishstack/css/tooling';
import { classLists, placesIn, wordsIn } from './places.ts';

export interface Completions {
  /** What a chosen suggestion takes the place of. */
  start: number;
  end: number;
  items: ProjectCompletion[];
}

export interface Mistake {
  start: number;
  end: number;
  message: string;
  suggestion: string;
}

export interface Help {
  complete(text: string, offset: number): Completions | null;
  hover(text: string, offset: number): { name: string; start: number; css: string } | null;
  colors(text: string): { start: number; end: number; color: ClassColor }[];
  mistakes(text: string): Mistake[];
  /** The changes that sort the lists between two places, or all of them. */
  sort(text: string, from?: number, to?: number): { start: number; end: number; text: string }[];
}

/** More are of no use to a reader, and slow to send to the editor. It asks again when more is typed. */
const MOST = 200;
const MOST_VARIANTS = 40;

/** The rules out of their `@layer`, moved to the left. */
function tidy(css: string): string {
  const open = css.indexOf('{');
  const end = css.indexOf('\n}', open);
  return css
    .slice(open + 1, end)
    .replace(/\n {2}/g, '\n')
    .trim();
}

/** `columns` and `cards` are good names for classes of one's own: `columns-1` and `card` were not meant. */
const isOwn = (name: string, suggestion: string) => suggestion.startsWith(`${name}-`) || name === `${suggestion}s`;

/** `css` is the stylesheet of the project with its imports in it, `others` what else it has: their classes are known. */
export function createHelp(css?: string, others: string[] = []): Help {
  const tooling = createTooling(css);
  const known = new Set(others.flatMap((text) => [...text.matchAll(/\.(-?[a-z_][\w-]*)/gi)].map(([, name]) => name)));
  const colors = new Map<string, ClassColor | null>();
  const colorOf = (name: string) => {
    let color = colors.get(name);
    if (color === undefined) colors.set(name, (color = tooling.color(name)));
    return color;
  };

  return {
    complete(text, offset) {
      const place = placesIn(text).find(({ start, end }) => start <= offset && offset <= end);
      if (!place) return null;
      const typed = text.slice(place.start, offset).split(/\s/).at(-1) as string;
      const start = offset - typed.length;
      const end = offset + text.slice(offset, place.end).split(/\s/, 1).join('').length;
      const all = tooling.complete(typed, Number.POSITIVE_INFINITY);
      const variants = all.filter(({ kind }) => kind === 'variant').slice(0, MOST_VARIANTS);
      const items = all.filter(({ kind }) => kind !== 'variant').slice(0, MOST - 1 - variants.length);
      // A right one that is in no list, such as `p-7` and `bg-brand/35`.
      if (typed && !items.some(({ label }) => label === typed)) {
        const info = tooling.hover(typed);
        const color = colorOf(typed);
        if (info) items.unshift({ label: typed, kind: info.kind, ...(color && { color }) });
      }
      return { start, end, items: [...items, ...variants] };
    },

    hover(text, offset) {
      const word = wordsIn(text).find(({ name, start }) => start <= offset && offset <= start + name.length);
      const info = word && tooling.hover(word.name);
      return info ? { name: word.name, start: word.start, css: tidy(info.css) } : null;
    },

    colors(text) {
      return wordsIn(text).flatMap(({ name, start }) => {
        const color = colorOf(name);
        return color ? [{ start, end: start + name.length, color }] : [];
      });
    },

    mistakes(text) {
      // Without the stylesheet, a class of the project looks like a mistake.
      if (!css) return [];
      const words = wordsIn(text).filter(({ name, sure }) => sure && !known.has(name) && !/"|&\w+;/.test(name));
      const found = new Map(
        tooling
          .diagnose(`class="${[...new Set(words.map(({ name }) => name))].join(' ')}"`)
          .map((each) => [each.className, each]),
      );
      return words.flatMap(({ name, start }) => {
        const { message, suggestion } = found.get(name) ?? {};
        // Without a name that is near, it is a class from somewhere else.
        if (!message || !suggestion || isOwn(name, suggestion) || text.includes(`.${name}`)) return [];
        return [{ start, end: start + name.length, message, suggestion }];
      });
    },

    sort(text, from = 0, to = text.length) {
      return classLists(text).flatMap(({ start, end }) => {
        if (end < from || start > to) return [];
        const list = text.slice(start, end);
        const sorted = tooling.sort(list).split(' ');
        let i = 0;
        const next = list.replace(/\S+/g, () => sorted[i++] as string);
        return next === list ? [] : [{ start, end, text: next }];
      });
    },
  };
}
