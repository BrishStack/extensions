// Help for the guides of @brishstack/press: the settings at the top of one, and the words after the language of a code
// block. The rules are those of its build.

interface Span {
  start: number;
  end: number;
}
interface Word extends Span {
  text: string;
  /** What stands before the `=`, or nothing. */
  key: string;
  value: string;
}
interface Block {
  language: string;
  /** Where the words after the language can begin. */
  start: number;
  end: number;
  words: Word[];
  /** How many lines of code it has. -1 when it does not end. */
  lines: number;
}
export interface Item {
  label: string;
  /** With `$0` where the writer goes on, as VS Code has it. */
  insert: string;
  about: string;
}
export interface Mistake extends Span {
  message: string;
}

const SETTINGS: Record<string, Item> = {
  title: { label: 'title', insert: 'title: ', about: 'The title of the page, in place of its first heading.' },
  description: {
    label: 'description',
    insert: 'description: ',
    about: 'What search engines show, in place of the first paragraph.',
  },
  home: {
    label: 'home',
    insert: 'home: true',
    about:
      'Draws the guide as the first page of a site: a large title, no side list, and a row for each line of a list.',
  },
};
const LIVE = 'Runs the block above its code. It is a module with a component as its default export.';
const WORDS: Record<string, Item> = {
  live: { label: 'live', insert: 'live', about: LIVE },
  'live=frame': {
    label: 'live=frame',
    insert: 'live=frame',
    about: 'Runs the block in a page of its own inside the page, where the reader can choose a device.',
  },
  'live=only': { label: 'live=only', insert: 'live=only', about: 'Runs the block and does not show its code.' },
  height: {
    label: 'height',
    insert: 'height=$0',
    about: 'How many pixels to keep free for a live example until it starts. Without it, 206.',
  },
  mark: { label: 'mark', insert: 'mark=$0', about: 'Marks lines, such as `mark=2,4-5`.' },
  add: { label: 'add', insert: 'add=$0', about: 'Shows lines as added, such as `add=3`.' },
  remove: { label: 'remove', insert: 'remove=$0', about: 'Shows lines as removed, such as `remove=4`.' },
  tab: {
    label: 'tab',
    insert: 'tab=$0',
    about: 'Names the tab of this block. Blocks with a tab that stand one after another belong together.',
  },
  from: {
    label: 'from',
    insert: 'from=$0',
    about: 'The file this block is a part of, as seen from the guide. Its lines must stand in there as they are.',
  },
  'check=no': { label: 'check=no', insert: 'check=no', about: 'Leaves the block out of `bspress check`.' },
};
const isScript = (language: string) => /^[jt]sx?$/i.test(language);
/** What may stand between the two `---`. With another line they are no front matter. */
const LINE = /^(?:[\w-]+:(?:\s|$)|\s|- |#|$)/;
const FENCE = /^(`{3,}|~{3,})(.*)$/;
const LIST = /^(?:[-*+]|\d{1,9}[.)])(?=[ \t]|$)/;

interface Lines {
  text: string;
  start: number;
}
const linesOf = (text: string): Lines[] => {
  let start = 0;
  return text.split('\n').map((line) => {
    const found = { text: line.replace(/\r$/, ''), start };
    start += line.length + 1;
    return found;
  });
};

/** The lines between the two `---` at the top, and whether the second is there. */
function frontOf(lines: Lines[]): { lines: Lines[]; closed: boolean } | null {
  if (lines[0]?.text.replace(/^\uFEFF/, '').trimEnd() !== '---') return null;
  const end = lines.findIndex(({ text }, at) => at > 0 && text.trimEnd() === '---');
  return { lines: lines.slice(1, end < 0 ? undefined : end), closed: end > 0 };
}

function readWords(info: string, start: number): Word[] {
  return [...info.matchAll(/(?:[^\s"]|"[^"]*"|")+/g)].map(({ 0: text, index }) => {
    const [, key = '', value = ''] = /^(?:([\w-]+)=)?(.*)$/s.exec(text) ?? [];
    return { text, key, value: value.replaceAll('"', ''), start: start + index, end: start + index + text.length };
  });
}

/** The marks of a quote and the spaces before a line. A tab counts as four spaces. */
function edge(text: string, most: number): { quotes: number; indent: number; at: number } {
  let [quotes, indent, at] = [0, 0, 0];
  for (; at < text.length; at++) {
    const c = text[at];
    if (c === ' ') indent++;
    else if (c === '\t') indent += 4;
    else if (c === '>' && indent < 4 && quotes < most) {
      quotes++;
      indent = 0;
      if (text[at + 1] === ' ') at++;
    } else break;
  }
  return { quotes, indent, at };
}

function blocksIn(lines: Lines[]): Block[] {
  const blocks: Block[] = [];
  let open: { block: Block; signs: string; line: number; quotes: number; list: number } | null = null;
  let comment = false;
  /** Where the text of the list item begins that a line may belong to. */
  let list = 0;
  const front = frontOf(lines);
  const first = front?.closed ? front.lines.length + 2 : 0;
  lines.forEach(({ text, start }, line) => {
    if (line < first) return;
    if (comment) {
      comment = !text.includes('-->');
      return;
    }
    let { quotes, indent, at } = edge(text, open ? open.quotes : Infinity);
    const empty = at === text.length;
    if (open) {
      // It also ends with the quote or the list item that it is in. How many lines it has is then not clear.
      if (quotes === open.quotes && (empty || indent >= open.list)) {
        const [, signs = '', info = ''] = FENCE.exec(text.slice(at)) ?? [];
        if (indent > open.list + 3 || signs[0] !== open.signs[0] || signs.length < open.signs.length || info.trim())
          return;
        open.block.lines = line - open.line - 1;
        open = null;
        return;
      }
      open = null;
      ({ quotes, indent, at } = edge(text, Infinity));
    }
    if (at === text.length) return;
    if (indent < list) list = 0;
    // Deeper than this it is code without a fence, or goes on with the text above.
    if (indent > list + 3) return;
    for (let sign = LIST.exec(text.slice(at)); sign; sign = LIST.exec(text.slice(at))) {
      const after = edge(text.slice(at + sign[0].length), 0);
      if (after.indent > 4) return;
      list = indent += sign[0].length + after.indent;
      at += sign[0].length + after.at;
    }
    if (text.startsWith('<!--', at)) {
      comment = !text.includes('-->', at);
      return;
    }
    const [, signs = '', info = ''] = FENCE.exec(text.slice(at)) ?? [];
    if (!signs || (signs[0] === '`' && info.includes('`'))) return;
    const [language, ...words] = readWords(info, start + at + signs.length);
    const end = start + text.length;
    const block = { language: language?.text ?? '', start: (language?.end ?? end) + 1, end, words, lines: -1 };
    blocks.push(block);
    open = { block, signs, line, quotes, list };
  });
  return blocks;
}

const has = ({ words }: Block, name: string) => words.some(({ text, key }) => (key || text) === name);

export function complete(text: string, offset: number): (Span & { items: Item[] }) | null {
  // What comes later changes nothing, but for the words on the same line.
  const next = text.indexOf('\n', offset);
  const lines = linesOf(text.slice(0, next < 0 ? undefined : next));
  const line = lines.at(-1) as Lines;
  const typed = line.text.slice(0, offset - line.start);
  const front = frontOf(lines);
  if (front && !front.closed && lines.length > 1) {
    if (!front.lines.every(({ text }, at) => at === front.lines.length - 1 || LINE.test(text))) return null;
    const [, name, value] = /^(?:([\w-]*)|home:\s+(\w*))$/.exec(typed) ?? [];
    const part = name ?? value;
    if (part === undefined) return null;
    const end = offset + (/^[\w-]*/.exec(line.text.slice(typed.length))?.[0].length ?? 0);
    const items =
      value === undefined
        ? Object.values(SETTINGS).filter(({ label }) => !front.lines.some(({ text }) => text.startsWith(`${label}:`)))
        : [{ label: 'true', insert: 'true', about: SETTINGS.home?.about ?? '' }];
    return { start: offset - part.length, end, items };
  }
  const block = blocksIn(lines).at(-1);
  if (!block || block.start <= line.start || block.lines >= 0 || offset < block.start) return null;
  // A value in quotes that are still open.
  if (text.slice(block.start, offset).split('"').length % 2 === 0) return null;
  const at = block.words.find(({ start, end }) => start <= offset && offset <= end);
  if (at?.text.slice(0, offset - at.start).match(/["=]/) && !at.text.startsWith('live=')) return null;
  const others = { ...block, words: block.words.filter((word) => word !== at) };
  const items = Object.values(WORDS).filter(({ label }) => {
    const name = label.replace(/=.*/, '');
    if (has(others, name)) return false;
    if (name === 'live' || name === 'check') return isScript(block.language);
    if (name === 'height') return has(others, 'live');
    return name !== 'tab' || !others.words.some(({ text }) => text === 'live=only');
  });
  return { start: at?.start ?? offset, end: at?.end ?? offset, items };
}

export function explain(text: string, offset: number): (Span & { text: string }) | null {
  const lines = linesOf(text);
  const front = frontOf(lines);
  for (const { text: line, start } of front?.closed ? front.lines : []) {
    const name = /^([\w-]+):/.exec(line)?.[1] ?? '';
    if (Object.hasOwn(SETTINGS, name) && start <= offset && offset <= start + name.length)
      return { start, end: start + name.length, text: SETTINGS[name]?.about ?? '' };
  }
  for (const { words } of blocksIn(lines))
    for (const { text: word, key, start, end } of words) {
      if (offset < start || offset > end) continue;
      const name = [word, key].find((each) => Object.hasOwn(WORDS, each));
      return name ? { start, end, text: WORDS[name]?.about ?? '' } : null;
    }
  return null;
}

const decode = (path: string) => {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
};

/** Whether a path leads to another computer, or is no path. */
export const isAddress = (path: string): boolean => /^(?:[\\/]{2}|[a-z][a-z\d+.-]*:)/i.test(path);

/** The files that blocks are a part of, as seen from the guide. */
export const filesIn = (text: string): (Span & { path: string })[] =>
  blocksIn(linesOf(text)).flatMap(({ words }) =>
    words.flatMap(({ key, value, start, end }) =>
      key === 'from' && value ? [{ path: decode(value), start, end }] : [],
    ),
  );

export const fileAt = (text: string, offset: number) =>
  filesIn(text).find(({ start, end }) => start <= offset && offset <= end) ?? null;

/** What the build refuses. Words that are not known are left alone, as they may be for another tool. */
export function mistakes(text: string): Mistake[] {
  const found: Mistake[] = [];
  const lines = linesOf(text);
  const front = frontOf(lines);
  if (front?.closed && front.lines.every(({ text }) => LINE.test(text)))
    for (const { text: line, start } of front.lines) {
      const [, name, raw = ''] = /^(title|description|home):\s(.*)$/.exec(line) ?? [];
      const value = raw.trim();
      if (!name || !value) continue;
      const add = (message: string) => found.push({ start, end: start + line.trimEnd().length, message });
      const quoted = /^(?:"((?:[^"\\]|\\.)*)"|'((?:[^']|'')*)')\s*(?:#.*)?$/.exec(value);
      if (name === 'home') {
        const plain = quoted ? (quoted[1] ?? quoted[2] ?? '') : value.replace(/(?:^|\s)#.*$/, '').trimEnd();
        if (!/^(?:true|false)$/.test(plain)) add('"home" can only be true or false.');
      } else if (!quoted && /^["'>|[{&*!]/.test(value)) add(`Write "${name}" as text on one line.`);
    }
  for (const block of blocksIn(lines)) {
    const only = block.words.some(({ key, value }) => key === 'live' && value === 'only');
    for (const { text: word, key, value, start, end } of block.words) {
      const add = (message: string) => found.push({ start, end, message });
      if (word === 'live' || key === 'live') {
        if (key && !['live', 'frame', 'only'].includes(value))
          add('"live" can only be "live", "live=frame" or "live=only".');
        else if (!isScript(block.language)) add('"live" works with tsx, ts, jsx and js.');
      } else if (key === 'height' && !/^\d+$/.test(value)) add('"height" must be a number, such as height=300.');
      else if (key === 'from' && !value) add('"from" must name a file, such as from=./button.tsx.');
      else if (key === 'check' && value !== 'no') add('"check" can only be "check=no".');
      else if (key === 'tab' && only) add('"live=only" shows no code, so it cannot be a tab.');
      else if (/^(?:mark|add|remove)$/.test(key)) {
        if (!/^\d+(?:-\d+)?(?:,\d+(?:-\d+)?)*$/.test(value)) add(`"${key}" must be lines, such as 1,3-5.`);
        else if (block.lines >= 0 && !value.split(',').every((part) => isThere(part, block.lines)))
          add(`"${key}" names a line that is not there.`);
      }
    }
  }
  return found;
}

const isThere = (part: string, count: number) => {
  const [from = 0, to = from] = part.split('-').map(Number);
  // An empty block has one line, which is empty.
  return from >= 1 && to >= from && to <= Math.max(count, 1);
};
