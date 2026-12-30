// Finds the icons of @brishstack/icons in a file. The pictures are read from the project's own copy of the package.

export type Variant = 'stroke' | 'fill';

export interface IconPlace {
  name: string;
  variant: Variant;
  start: number;
  end: number;
}

export interface Icons {
  names: string[];
  /** The icon that is named at this place. */
  at(text: string, offset: number): IconPlace | null;
  /** The place of the name in `<bs-icon name="...">` and `<Icon name="...">`, also when it is empty or not right yet. */
  typedAt(text: string, offset: number): Omit<IconPlace, 'name'> | null;
}

const TAG = /<(bs-icon|Icon|[A-Z]\w*Icon)\b(?:[^>"']|"[^"]*"|'[^']*')*/g;
const IMPORT = /\bimport\s*\{([^}]*)\}\s*from\s*["']@brishstack\/icons\/(?:set|jsx)["']/g;
const FILE = /\/svg\/(stroke|fill)\/([\w-]+)\.svg/g;
/** `arrow-up` as it is called in a program. */
const camel = (name: string) => name.replace(/-(\w)/g, (_, c: string) => c.toUpperCase());

/** The match of `pattern` around a place. Only the text near it is read. */
function around(pattern: RegExp, text: string, offset: number): { match: RegExpExecArray; start: number } | null {
  const from = Math.max(0, offset - 3000);
  for (const match of text.slice(from, offset + 3000).matchAll(pattern)) {
    const start = from + match.index;
    if (start <= offset && offset <= start + match[0].length) return { match, start };
  }
  return null;
}

export function createIcons(names: string[]): Icons {
  const byName = new Map(
    names.flatMap((name) => [
      [name, name],
      [camel(name), name],
    ]),
  );
  for (const name of names) {
    byName.set(`${camel(`-${name}`)}Icon`, name);
    // `package` is a word of the language, so the set calls it `packageIcon`.
    byName.set(`${camel(name)}Icon`, name);
  }

  const typedAt: Icons['typedAt'] = (text, offset) => {
    const tag = around(TAG, text, offset);
    if (!tag || !/^(?:bs-icon|Icon)$/.test(tag.match[1] as string)) return null;
    const name = /\sname\s*=\s*(["'])([^"']*)\1/.exec(tag.match[0]);
    if (!name) return null;
    const end = tag.start + name.index + name[0].length - 1;
    const start = end - (name[2] as string).length;
    return start <= offset && offset <= end ? { start, end, variant: variantOf(tag.match[0]) } : null;
  };

  return {
    names,
    typedAt,
    at(text, offset) {
      const typed = typedAt(text, offset);
      if (typed) {
        const name = text.slice(typed.start, typed.end);
        return names.includes(name) ? { ...typed, name } : null;
      }
      const make = (word: string, start: number, variant: Variant = 'stroke'): IconPlace | null => {
        const name = byName.get(word);
        const end = start + word.length;
        return name && start <= offset && offset <= end ? { name, variant, start, end } : null;
      };
      const file = around(FILE, text, offset);
      if (file) {
        const [whole, variant, name] = file.match as unknown as [string, Variant, string];
        return make(name, file.start + whole.length - 4 - name.length, variant);
      }
      const list = around(IMPORT, text, offset);
      if (list) {
        const from = list.start + list.match[0].indexOf('{') + 1;
        for (const word of (list.match[1] as string).matchAll(/\w+/g)) {
          const found = make(word[0], from + word.index);
          if (found) return found;
        }
        return null;
      }
      const tag = around(TAG, text, offset);
      return tag && make(tag.match[1] as string, tag.start + 1, variantOf(tag.match[0]));
    },
  };
}

const variantOf = (tag: string): Variant => (/\svariant\s*=\s*["'{\s]*fill\b/.test(tag) ? 'fill' : 'stroke');

/** An SVG file as the address of a picture. A picture does not know the colour of the text around it. */
export function picture(svg: string, color: string, size: number): string {
  const drawn = svg.replace('<svg', `<svg width="${size}" height="${size}"`).replaceAll('currentColor', color);
  return `data:image/svg+xml;base64,${Buffer.from(drawn).toString('base64')}`;
}
