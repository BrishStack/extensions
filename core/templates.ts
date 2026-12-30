// Finds the `html` templates of @brishstack/web in a program, and what is written wrong in them.
import { checkTemplate } from '@brishstack/web/tooling';

interface Span {
  start: number;
  end: number;
}

/** The text between the backticks. A slot is all of `${…}`. */
export interface Template extends Span {
  slots: Span[];
}

const TAG = /(?:^|[^\w$.])(?:html|svg|mathml)$/;
/** Before these a slash starts a pattern, and does not divide. */
const BEFORE_PATTERN = /[(,=:[!&|?{};+\-*%~^>]/;
const WORDS = /(?:^|[^\w$.])(?:return|typeof|case|of|in|do|else|void|delete|throw|new|await|yield)$/;
/** After these it divides: `i++ / 2`, `size! / 2`. */
const BEFORE_DIVISION = /(?:\+\+|--|[\w$)\]]!)$/;
/** Nobody writes templates this deep in each other. */
const DEEPEST = 60;

/** For each kind of quote, the end of the last line that was searched without finding one. */
let without: Record<string, number> = {};
let last: { text: string; templates: Template[] } | null = null;
/** Comments, strings, patterns and what is written in templates. */
let texts: Span[] = [];

/** In the order in which they begin. One that does not end is left out. */
export function templatesIn(text: string): Template[] {
  if (last?.text === text) return last.templates;
  const templates: Template[] = [];
  without = {};
  texts = [];
  if (/\b(?:html|svg|mathml)`/.test(text)) readProgram(text, 0, 0, templates);
  templates.sort((a, b) => a.start - b.start);
  last = { text, templates };
  return templates;
}

/** Reads a program up to the `}` that ends its slot, or the end of the file. Gives the place after it, or -1. */
function readProgram(text: string, from: number, deep: number, out: Template[]): number {
  let braces = 0;
  // The last place that was not a space or a comment.
  let before = from - 1;
  for (let i = from; i < text.length; i++) {
    const c = text[i] as string;
    if (/\s/.test(c)) continue;
    if (c === '/' && text[i + 1] === '/') {
      const end = text.indexOf('\n', i);
      texts.push({ start: i + 1, end: end < 0 ? text.length : end });
      if (end < 0) break;
      i = end;
      continue;
    }
    if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      texts.push({ start: i + 1, end: end < 0 ? text.length : end + 1 });
      if (end < 0) break;
      i = end + 1;
      continue;
    }
    if (c === '"' || c === "'") i = endOfLine(text, i, c);
    else if (c === '/') {
      const near = text.slice(Math.max(0, before - 10), before + 1);
      const pattern = BEFORE_PATTERN.test(near.at(-1) as string) && !BEFORE_DIVISION.test(near);
      if (before < from || pattern || WORDS.test(near)) i = endOfLine(text, i, '/');
    } else if (c === '`') {
      const tagged = TAG.test(text.slice(Math.max(0, before - 6), before + 1));
      i = readTemplate(text, i + 1, deep, tagged, out) - 1;
      if (i < 0) return -1;
    } else if (c === '{') braces++;
    else if (c === '}' && braces-- === 0 && deep > 0) return i + 1;
    before = i;
  }
  return deep > 0 ? -1 : text.length;
}

/** The end of a string or pattern. One that does not end on its line is none, such as the `'` in a text of JSX. */
function endOfLine(text: string, from: number, end: string): number {
  // Else a long line full of them would be read to its end for each one.
  if (from < (without[end] ?? 0)) return from;
  let list = false;
  let i = from + 1;
  for (; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') i += text.startsWith('\r\n', i + 1) ? 2 : 1;
    else if (c === '\n') break;
    else if (end === '/' && c === '[') list = true;
    else if (end === '/' && c === ']') list = false;
    else if (c === end && !list) {
      texts.push({ start: from + 1, end: i });
      return i;
    }
  }
  without[end] = i;
  return from;
}

function readTemplate(text: string, start: number, deep: number, tagged: boolean, out: Template[]): number {
  if (deep >= DEEPEST) return -1;
  const slots: Span[] = [];
  let from = start;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') i++;
    else if (c === '`') {
      texts.push({ start: from, end: i });
      if (tagged) out.push({ start, end: i, slots });
      return i + 1;
    } else if (c === '$' && text[i + 1] === '{') {
      texts.push({ start: from, end: i });
      const end = readProgram(text, i + 2, deep + 1, out);
      if (end < 0) return -1;
      slots.push({ start: i, end });
      from = end;
      i = end - 1;
    }
  }
  texts.push({ start: from, end: text.length });
  return -1;
}

/** Whether a place is in a comment, a string or the text of a template. */
export function inText(text: string, offset: number): boolean {
  last = null;
  texts = [];
  without = {};
  readProgram(text, 0, 0, []);
  return texts.some(({ start, end }) => start <= offset && offset <= end);
}

const blank = (text: string, by: string) => text.replace(/[^\r\n]/g, by);

/** The innermost template around a place, and what of its tag stands before that place. */
function tagAt(text: string, offset: number): { template: Template; tag: string } | null {
  const template = templatesIn(text).findLast(({ start, end }) => start <= offset && offset <= end);
  if (!template || template.slots.some(({ start, end }) => start < offset && offset < end)) return null;
  const html = asHtml(text, template).slice(template.start, offset);
  // Texts in quotes may have a `>` too.
  const tag = /<(?:[^<>"']|"[^"]*"|'[^']*')*(?:"[^"]*|'[^']*)?$/.exec(html.slice(html.lastIndexOf('<')))?.[0];
  return tag ? { template, tag } : null;
}

function asHtml(text: string, { start, end, slots }: Template): string {
  let out = '';
  let at = start;
  for (const slot of slots) {
    out += text.slice(at, slot.start) + blank(text.slice(slot.start, slot.end), 'x');
    at = slot.end;
  }
  return blank(text.slice(0, start), ' ') + out + text.slice(at, end) + blank(text.slice(end), ' ');
}

/**
 * The file as HTML for a place in a tag: all but the template around it is blank, so each place is where it was. Null
 * outside of a tag, and in a list of classes, which has help of its own.
 */
export function htmlAt(text: string, offset: number): string | null {
  const found = tagAt(text, offset);
  if (!found || /\sclass(?:name)?\s*=\s*(?:"[^"]*|'[^']*)$/i.test(found.tag)) return null;
  return asHtml(text, found.template);
}

/** The name of an attribute that is being written, and whether a value is given after it. */
export function attributes(text: string, offset: number): (Span & { given: boolean }) | null {
  const { tag } = tagAt(text, offset) ?? {};
  const typed = tag && /^<[a-z](?:[^"']|"[^"]*"|'[^']*')*\s([\w:.-]*)$/i.exec(tag)?.[1];
  if (typed === undefined) return null;
  // A new one, maybe right before another.
  if (!typed) return { start: offset, end: offset, given: false };
  const more = /^[\w:.-]*/.exec(text.slice(offset, offset + 100))?.[0] as string;
  const end = offset + more.length;
  return { start: offset - typed.length, end, given: /^\s*=/.test(text.slice(end, end + 100)) };
}

/** `onkeydown` as `onKeyDown`. */
export const eventName = (name: string): string =>
  name.replace(
    /^on(?:(after|animation|before|context|dbl|drag|focus|key|mouse|pointer|touch|transition)(?=\w))?(\w)(\w*)$/,
    (_, first: string | undefined, letter: string, rest: string) =>
      `on${first ? (first[0] as string).toUpperCase() + first.slice(1) : ''}${letter.toUpperCase()}${rest}`,
  );

export interface TemplateMistake extends Span {
  message: string;
}

/** Whether `html` is the one of `@brishstack/web`. Another package may have one of its own, with other rules. */
export const usesOurs = (text: string): boolean =>
  text.includes('@brishstack/web') &&
  [...text.matchAll(/\{([^{}]{0,2000})\}\s{0,99}from\s{0,99}['"][^'"\n]{0,999}@brishstack\/web/g)].some(([, names]) =>
    /\b(?:html|svg|mathml)\b/.test(names as string),
  );

// shortcut: reads the text as it is written, so a `<` written as `\x3c` is not seen; when somebody writes such.
export function mistakesIn(text: string): TemplateMistake[] {
  if (!usesOurs(text)) return [];
  return templatesIn(text).flatMap(({ start, end, slots }) => {
    const strings = [...slots, { start: end }].map((slot, i) => text.slice(slots[i - 1]?.end ?? start, slot.start));
    const mistake = checkTemplate(strings);
    const slot = mistake && slots[mistake.slot];
    if (!slot) return [];
    const message = mistake.message.replace(/ \(after ".*"\)$/s, '');
    return [{ start: slot.start, end: slot.end, message: `${message.charAt(0).toUpperCase()}${message.slice(1)}.` }];
  });
}
