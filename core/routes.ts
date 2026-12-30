// Finds the routes of @brishstack/router in a program, and the page that a link leads to.
export interface Route {
  /** With the paths of the routes around it. */
  whole: string;
  /** Where its own path stands. */
  start: number;
  end: number;
  /** Where the name or the file of its page stands, when it has one. */
  page?: number;
  parent: Route | null;
  /** Whether its file makes the router. Else it may be a part of the routes only. */
  main: boolean;
}

interface Frame {
  /** `route(`, a tag that is not closed yet, what stands between two tags, or a bracket. */
  kind: 'call' | 'tag' | 'element' | '(' | '[' | '{';
  route: Route | null;
}

// Comments first. The `//` of an address is none.
const TOKEN =
  /(?<!:)\/\/|\/\*|<!--|(?<![\w$.])route(?=\()|<(?:Route|bs-route)(?![\w.-])|<\/(?:Route|bs-route)\s{0,9}>|(?<![\w$.-])\[?(path|view|lazy)\]?\s{0,9}(?::|=\s{0,9}(?=["'{]))|(?<!\\)`|["'/()[\]{}>]/g;
const COMMENTS: Record<string, string> = { '//': '\n', '/*': '*/', '<!--': '-->' };
const OPENS: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
const PATH = /\s{0,99}(["'`])(\/[^"'`\s$]*)\1/y;
/** A text with values in it, as long as they are simple. */
const TEMPLATE = /`(?:\\[\s\S]|\$\{[^{}`]*\}|\$(?!\{)|[^`\\$])*`/y;
const PATTERN = /[(,=:[!&|?{;]\s{0,20}$/;
const NAME = /\s{0,99}(?!(?:async|function)\b)(?:[\w$]+\.){0,9}([A-Za-z_$][\w$]*)(?!\s{0,9}(?:=>|[(?])|[\w$])/y;
const FILE = /[^'"]{0,80}?\bimport\(\s{0,99}["']/y;
/** How far down an open bracket is looked for. */
const DEEPEST = 50;

const readAt = (pattern: RegExp, text: string, at: number) => {
  pattern.lastIndex = at;
  return pattern.exec(text);
};

/** In the order in which they begin. */
export function routesIn(text: string): Route[] {
  // Another router may have a `Route` too.
  if (!text.includes('@brishstack/router')) return [];
  const main = /\bcreateRouter\b|<(?:Router|bs-router)\b/.test(text);
  const routes: Route[] = [];
  const stack: Frame[] = [];
  const add = (kind: 'call' | 'tag', around: Route | null) => {
    const route: Route = { whole: around?.whole ?? '/', start: -1, end: -1, parent: around, main };
    routes.push(route);
    stack.push({ kind, route });
    return route;
  };
  const setPath = (route: Route, found: RegExpExecArray) => {
    const path = found[2] as string;
    route.end = found.index + found[0].length - 1;
    route.start = route.end - path.length;
    const before = route.parent?.whole ?? '/';
    route.whole = path === '/' ? before : before === '/' ? path : before + path;
  };
  /** Closes the nearest of these kinds. Not one outside of a route that is still open. */
  const close = (kinds: string[], stop: string[]) => {
    for (let i = stack.length - 1; i >= 0 && i > stack.length - DEEPEST; i--) {
      const { kind } = stack[i] as Frame;
      if (kinds.includes(kind)) {
        stack.length = i;
        return;
      }
      if (stop.includes(kind)) return;
    }
  };
  /** For each kind of quote, the end of the last line that was searched without finding one. */
  const without: Record<string, number> = {};

  TOKEN.lastIndex = 0;
  for (let m = TOKEN.exec(text); m; m = TOKEN.exec(text)) {
    const [token, name] = m;
    const top = stack.at(-1);
    const around = top?.route ?? null;
    const ends = COMMENTS[token];
    if (ends) {
      const end = text.indexOf(ends, m.index + token.length);
      if (end < 0) break;
      TOKEN.lastIndex = end + ends.length;
    } else if (token === 'route') {
      const path = readAt(PATH, text, m.index + 6);
      if (!path) continue;
      setPath(add('call', around), path);
      TOKEN.lastIndex = PATH.lastIndex;
    } else if (token.startsWith('</')) close(['element'], []);
    else if (token.startsWith('<')) add('tag', around);
    else if (name) {
      const inTag = top?.kind === 'tag' && token.includes('=');
      const inCall = top?.kind === '{' && stack.at(-2)?.kind === 'call' && token.endsWith(':');
      if (!around || !(inTag || inCall)) continue;
      const brace = text[TOKEN.lastIndex] === '{';
      const at = TOKEN.lastIndex + (inTag && (name !== 'path' || brace) ? 1 : 0);
      if (name === 'path') {
        const path = inTag && readAt(PATH, text, at);
        if (path) setPath(around, path);
        continue;
      }
      const named = readAt(NAME, text, at)?.[1];
      if (named) around.page = NAME.lastIndex - named.length;
      else if (name === 'lazy' && readAt(FILE, text, at)) around.page = FILE.lastIndex;
    } else if (token === '`') {
      const whole = readAt(TEMPLATE, text, m.index);
      // Angular has its tags in one.
      if (whole && !whole[0].includes('<bs-route')) TOKEN.lastIndex = TEMPLATE.lastIndex;
    } else if (token === '"' || token === "'") skipLine(text, m.index, token, without);
    else if (token === '/') {
      if (PATTERN.test(text.slice(Math.max(0, m.index - 21), m.index))) skipLine(text, m.index, token, without);
    } else if (token === '>') {
      if (top?.kind !== 'tag') continue;
      if (text[m.index - 1] === '/') stack.pop();
      else top.kind = 'element';
    } else if (token === ')') close(['(', 'call'], ['tag', 'element']);
    else if (OPENS[token]) close([OPENS[token]], ['tag', 'element', 'call']);
    else stack.push({ kind: token as Frame['kind'], route: around });
  }
  return routes.filter(({ start }) => start >= 0);
}

/** Goes on after a string or pattern. One that does not end on its line is none, such as the `'` in a text of JSX. */
function skipLine(text: string, from: number, end: string, without: Record<string, number>): void {
  if (from < (without[end] ?? 0)) return;
  let list = false;
  let i = from + 1;
  for (; i < text.length && text[i] !== '\n'; i++) {
    const c = text[i];
    if (c === '\\') i++;
    else if (end === '/' && (c === '[' || c === ']')) list = c === '[';
    else if (c === end && !list) {
      TOKEN.lastIndex = i + 1;
      return;
    }
  }
  without[end] = i;
}

const LINK =
  /(?:(?<![\w$.:@-])(?:to|bsLink)\s{0,9}=\s{0,9}(?:\{\s{0,9})?|(?<![\w$])(?:go|href|preload|redirect)\(\s{0,40})$/;

/** The path of the link at a place, as in `<Link to="…">` and `router.go('…')`. */
export function linkAt(text: string, offset: number): { path: string; start: number; end: number } | null {
  const line = text.slice(Math.max(text.lastIndexOf('\n', offset - 1) + 1, offset - 500), offset);
  const before = /["'`][^"'`]*$/.exec(line)?.[0];
  if (!before) return null;
  const start = offset - before.length + 1;
  const path = /^\/[^\s"'`]*/.exec(text.slice(start, offset + 500))?.[0];
  if (!path || start + path.length < offset || text[start + path.length] !== before[0]) return null;
  return LINK.test(text.slice(Math.max(0, start - 61), start - 1)) ? { path, start, end: start + path.length } : null;
}

/** The routes for the path of a link, among those of several files. */
export function pick(path: string, files: Route[][]): { file: number; route: Route }[] {
  const all = files.flatMap((routes, file) => routes.map((route) => ({ file, route })));
  const known = new Map<string, typeof all>();
  const find = (path: string): typeof all => {
    const before = known.get(path);
    if (before) return before;
    const same = all.filter(({ route }) => route.whole === path);
    const main = same.filter(({ route }) => route.main);
    let found = main.length ? main : same;
    if (!found.length) {
      // The routes around it are in another file, and must be there too.
      found = all.filter(
        ({ route: { whole } }) => whole !== '/' && path.endsWith(whole) && find(path.slice(0, -whole.length)).length,
      );
      const longest = Math.max(...found.map(({ route }) => route.whole.length));
      found = found.filter(({ route }) => route.whole.length === longest);
    }
    known.set(path, found);
    return found;
  };
  const found = find(path);
  // An inner `/` is the page of the route around it.
  const outer = new Set<Route>();
  for (const { route } of found) for (let at = route.parent; at && !outer.has(at); at = at.parent) outer.add(at);
  return found.filter(({ route }) => !outer.has(route));
}
