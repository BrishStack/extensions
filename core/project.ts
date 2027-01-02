// What a project uses. Nothing of ours is loaded for a project that has none of our packages, so this file stays small.

export interface Uses {
  css: boolean;
  icons: boolean;
  js: boolean;
  ui: boolean;
  primitives: boolean;
  store: boolean;
  router: boolean;
  press: boolean;
  editor: boolean;
  tailwind: boolean;
}

const lists = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'];

export function usesOf(packageJson: string): Uses {
  let data: Record<string, unknown> | null = null;
  try {
    data = JSON.parse(packageJson);
  } catch {
    // Someone is writing in it.
  }
  const names = new Set([data?.name, ...lists.flatMap((list) => Object.keys(data?.[list] ?? {}))]);
  return {
    css: names.has('@brishstack/css') || names.has('@brishstack/ui'),
    icons: names.has('@brishstack/icons'),
    js: names.has('@brishstack/js') || names.has('@brishstack/web'),
    ui: names.has('@brishstack/ui'),
    primitives: names.has('@brishstack/primitives'),
    store: names.has('@brishstack/store'),
    router: names.has('@brishstack/router'),
    press: names.has('@brishstack/press'),
    editor: names.has('@brishstack/editor'),
    tailwind: names.has('tailwindcss'),
  };
}

export interface Project extends Uses {
  /** Where the stylesheets are looked for. */
  folder: string;
  /** Where the search for installed packages starts, and goes up from. */
  near: string;
}

/** What a folder has, with what the folders above it have. */
export function join(uses: Uses | null, folder: string, above: Project | null): Project | null {
  if (!uses || !(uses.css || uses.icons || uses.js || uses.primitives || uses.router || uses.press || uses.editor))
    return above;
  return {
    css: uses.css || !!above?.css,
    icons: uses.icons || !!above?.icons,
    js: uses.js || !!above?.js,
    ui: uses.ui || !!above?.ui,
    primitives: uses.primitives || !!above?.primitives,
    store: uses.store || !!above?.store,
    router: uses.router || !!above?.router,
    press: uses.press || !!above?.press,
    editor: uses.editor || !!above?.editor,
    tailwind: uses.tailwind || !!above?.tailwind,
    folder: !uses.css && above?.css ? above.folder : folder,
    near: folder,
  };
}

export const isStylesheet = (css: string): boolean =>
  /@import\s+(?:url\(\s*)?["']@brishstack\/css["']/i.test(css.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, ''));

/** The stylesheet that shares most folders with a file. */
export function nearest(file: string, stylesheets: string[]): string | undefined {
  const parts = file.split(/[\\/]/);
  const shared = (other: string) => {
    const folders = other.split(/[\\/]/).slice(0, -1);
    const end = folders.findIndex((part, i) => part !== parts[i]);
    // Of two that share as much, the one with fewer folders of its own.
    const same = end < 0 ? folders.length : end;
    return same * 1000 - folders.length;
  };
  return stylesheets.toSorted((a, b) => shared(b) - shared(a))[0];
}
