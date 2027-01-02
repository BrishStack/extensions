import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { transform } from 'esbuild';
import { blocksOf, componentAt, fit, guideOf, importsFor } from '../core/guides.ts';
import { allGuides } from '../vscode/guides.mts';

const at = (marked: string): [string, number] => [marked.replace('|', ''), marked.indexOf('|')];
const found = (marked: string) => {
  const place = componentAt(...at(marked));
  return place && `${place.from}/${place.slug}`;
};
const guide = (code: string) => ({ from: 'ui' as const, slug: 'x', title: 'X', about: '', code });
/** As VS Code does: parts that overlap are refused, and of two at one place the first stays first. */
const apply = (text: string, edits: { start: number; end: number; text: string }[]) => {
  let out = '';
  let at = 0;
  for (const edit of edits.toSorted((a, b) => a.start - b.start)) {
    assert.ok(edit.start >= at, 'edits overlap');
    out += text.slice(at, edit.start) + edit.text;
    at = edit.end;
  }
  return out + text.slice(at);
};
const CARD =
  "import { Card } from '@brishstack/ui/card';\n\nexport default () => (\n  <Card.Root>\n    a\n  </Card.Root>\n);";

test('reads the title, the first sentence and the first example of a guide', () => {
  const text =
    '# Card\n\nA `box`, not a [Dialog](dialog.md). More.\n\n```tsx live height=2\nx;\n```\n\n```tsx live\ny;\n```\n';
  assert.deepEqual(guideOf('ui', 'card', text), {
    from: 'ui',
    slug: 'card',
    title: 'Card',
    about: 'A box, not a Dialog.',
    code: 'x;',
  });
  const page = '# Blocks\n\nx\n\n## Sign in\n\nTry it.\n\n```tsx live=frame\na;\n```\n\n## Good to know\n\nx\n';
  assert.deepEqual(blocksOf('blocks', page), [
    { from: 'blocks', slug: 'sign-in', title: 'Sign in', about: '', code: 'a;' },
  ]);
});

test('knows the component at a place by its import', () => {
  const start =
    'import { Card, type X } from \'@brishstack/ui/card\';\nimport { DatePicker as Day, createDialog } from "@brishstack/primitives";\n';
  assert.equal(found(`${start}<Card.Ti|tle>`), 'ui/card');
  assert.equal(found(`${start}</Ca|rd>`), 'ui/card');
  assert.equal(found(`${start}<Button as={Ca|rd}>`), 'ui/card');
  assert.equal(found(`${start}<Da|y />`), 'primitives/date-picker');
  assert.equal(found(`${start}x = create|Dialog()`), 'primitives/dialog');
  assert.equal(found("import { C|ard } from '@brishstack/ui/card';"), 'ui/card');
  assert.equal(found("import { Card } from '@brishstack/ui/ca|rd';"), null);
  assert.equal(found(`${start}<p>A Ca|rd</p>`), null);
  assert.equal(found(`${start}// see (Ca|rd)`), null);
  assert.equal(found(`${start}  return Ca|rd;`), 'ui/card');
  assert.equal(found(`${start}my.Ca|rd`), null);
  assert.equal(found(`${start}<Other|>`), null);
  assert.equal(found("import { Card } from './card';\n<Ca|rd>"), null);
  assert.equal(found("import { Card } from '@brishstack/ui-kit/card';\n<Ca|rd>"), null);
});

test('knows the names of the editor, from each library', () => {
  const from = (path: string, name: string) =>
    found(`import { ${name} } from '@brishstack/editor${path}';\nx(${name}|)`);
  assert.equal(from('', 'Editor'), 'editor/brishstack');
  assert.equal(from('/react', 'Editor'), 'editor/react');
  assert.equal(from('/core', 'Editor'), 'editor/plain-page');
  assert.equal(from('/vue', 'block'), 'editor/own-blocks');
  assert.equal(from('/html', 'renderHtml'), 'editor/server');
  assert.equal(from('/solid', 'toggleMark'), 'editor/commands');
  assert.equal(from('', 'Upload'), 'editor/files');
  assert.equal(from('', 'Labels'), null);
  assert.equal(from('/ime', 'ime'), null);
  const guides = allGuides().filter((each) => each.from === 'editor');
  const index = (path: string) => readFileSync(new URL(`../../editor/src/${path}/index.ts`, import.meta.url), 'utf8');
  for (const [, list] of index('core').matchAll(/^export \{([^}]*)\}/gm))
    for (const each of (list as string).split(',')) {
      const name = each.trim().replace(/^type /, '');
      if (!name) continue;
      const slug = from('/core', name)?.slice(7);
      assert.ok(
        guides.some((guide) => guide.slug === slug && guide.about && !guide.code),
        `${name}: ${slug}`,
      );
    }
});

test('fits an example in at a place, and imports what is missing', () => {
  const [text, offset] = at(
    "import { x } from 'y';\nimport './z.css';\n\nconst a = (\n    <div>\n      |\n    </div>\n);\n",
  );
  assert.equal(
    apply(text, fit(text, offset, offset, guide(CARD)) ?? []),
    "import { x } from 'y';\nimport './z.css';\nimport { Card } from '@brishstack/ui/card';\n\nconst a = (\n    <div>\n      <Card.Root>\n        a\n      </Card.Root>\n    </div>\n);\n",
  );
  const tabs = fit('\t', 1, 1, guide(CARD), '\t')?.at(-1)?.text;
  assert.equal(tabs, '<Card.Root>\n\t\ta\n\t</Card.Root>');
  // In a file without imports.
  assert.equal(
    apply('a', fit('a', 1, 1, guide(CARD)) ?? []).split('\n')[0],
    "import { Card } from '@brishstack/ui/card';",
  );
});

test('uses the imports that are there', () => {
  const done = (first: string, code = CARD) => {
    const text = `${first}\nx`;
    const edits = fit(text, text.length, text.length, guide(code));
    return edits && apply(text, edits).split('\nx')[0];
  };
  for (const same of [
    "import { Card } from '@brishstack/ui/card';",
    "import { a, Card } from '@brishstack/ui';",
    "import {\n  Card,\n} from '@brishstack/ui/card'",
    "import {\n  Card, // don't remove\n} from '@brishstack/ui/card';",
    "  import { Card } from '@brishstack/ui/card';",
  ])
    assert.equal(done(same), same);
  const signal = "import { For, signal } from '@brishstack/js';\n\nexport default () => (\n  <p />\n);";
  assert.equal(
    done("import { memo, signal } from '@brishstack/js';", signal),
    "import { memo, signal, For } from '@brishstack/js';",
  );
  assert.equal(
    done("import {\n  memo,\n} from '@brishstack/js';", signal),
    "import {\n  memo, For, signal,\n} from '@brishstack/js';",
  );
  const types = [{ source: '@brishstack/js', names: [{ name: 'Renderable', local: 'Renderable', type: true }] }];
  const typed = (text: string) => importsFor(text, text.length, types)?.map((edit) => edit.text);
  assert.deepEqual(typed(''), ["import type { Renderable } from '@brishstack/js';\n"]);
  assert.deepEqual(typed("import { signal } from '@brishstack/js';\n"), [', type Renderable']);
  for (const there of [
    'import type { Renderable }',
    'import { type Renderable }',
    'import { signal, type Renderable }',
  ])
    assert.deepEqual(typed(`${there} from '@brishstack/js';\n`), [], there);
  assert.equal(typed("import { Renderable } from './x';\n"), undefined);
  // For a short word only a declaration or another import takes a name.
  const word = (text: string) =>
    importsFor(text, text.length, [{ source: '@brishstack/js', names: [{ name: 'signal', local: 'signal' }] }], true)
      ?.length;
  for (const free of [
    "fetch('/a', { signal });",
    'f({ signal: c.signal });',
    '// a signal (once)',
    '<p>signal (all)</p>',
  ])
    assert.equal(word(`${free}\n`), 1, free);
  for (const taken of [
    'const signal = 1;',
    'const { a, signal } = x;',
    'function signal() {}',
    "import { signal } from './x';",
  ])
    assert.equal(word(`${taken}\n`), undefined, taken);
  // Not into a comment.
  const cached = "import {\n  memo, // cache\n} from '@brishstack/js';";
  assert.equal(done(cached, signal), `${cached}\nimport { For, signal } from '@brishstack/js';`);
  // The name means something else here.
  for (const other of [
    "import { Card } from './card';",
    "import Card from './card';",
    'const Card = 1;',
    "import x, { Card } from './cards';",
    "import * as Card from './card';",
    "import type { Card } from './types';",
    "import { type Card } from './types';",
    'const { Card } = x;',
    'const a = 1, Card = 2;',
    "const a = 1;\nimport { Card } from './card';",
    'const f = ({ a, Card }) => 1;',
    "import { Card } from '@brishstack/primitives/card';",
  ])
    assert.equal(done(other), null, other);
});

test('puts the imports where imports can be', () => {
  const line = "import { Card } from '@brishstack/ui/card';\n";
  for (const [before, after] of [
    ["import a from 'a';\n", "/*\nimport old from 'old';\n*/\n"],
    ["import a from 'a';\n", "const s = `\nimport b from 'b';\n`;\n"],
    ["import d from './d.json' with {\n  type: 'json',\n};\n", ''],
    ["import a from 'a'; // why\n", ''],
    ["import a from 'a';\n", "import A = N.B;\nf('x');\n"],
    ["import a from 'a';\n", "const b = import('b');\n"],
    ["/* import { Card } from '@brishstack/ui/card'; */\nimport a from 'a';\r\n", ''],
    ['#!/usr/bin/env node\n', 'f();\n'],
    ["// Of us.\n'use client';\n", 'f();\n'],
    ['// @ts-check\n', 'f();\n'],
    ['', '/** Of f. */\nf();\n'],
  ] as const) {
    const text = before + after;
    const out = apply(text, fit(text, text.length, text.length, guide(CARD)) ?? []);
    assert.ok(out.startsWith(before + line), JSON.stringify(out));
    assert.ok(out.includes(after), JSON.stringify(out));
  }
  const oneLine = "import a from 'a'; f();";
  assert.match(
    apply(oneLine, fit(oneLine, 23, 23, guide(CARD)) ?? []),
    /^import a from 'a';\nimport \{ Card .*;\n+ ?f\(\);/,
  );
  // Right after the imports, and never in them.
  const text = "import { a } from 'a';\n";
  assert.equal(
    apply(text, fit(text, text.length, text.length, guide(CARD)) ?? []).indexOf('<Card'),
    text.length + line.length,
  );
  assert.equal(fit(text, 11, 11, guide(CARD)), null);
  assert.equal(fit(`${text}x`, 0, text.length + 1, guide(CARD)), null);
});

test('does not fit in what has a state of its own', () => {
  assert.equal(fit('', 0, 0, guide('export default () => {\n  const a = 1;\n  return <p>{a}</p>;\n};')), null);
  assert.equal(fit('', 0, 0, guide('const a = 1;\n\nexport default () => (\n  <p />\n);')), null);
  assert.equal(fit('', 0, 0, guide('export default () => <p />;'))?.at(-1)?.text, '<p />');
});

test('has a guide for every component, and each example is right code', async () => {
  const guides = allGuides();
  assert.ok(guides.length > 140, `${guides.length}`);
  assert.equal(new Set(guides.map(({ from, slug }) => `${from}/${slug}`)).size, guides.length);
  let fitted = 0;
  for (const each of guides) {
    const name = `${each.from}/${each.slug}`;
    assert.ok(each.title && !/[[\]`]/.test(each.about), name);
    if (!each.code) continue;
    await transform(each.code, { loader: 'tsx', jsx: 'preserve' });
    // As in a program that has something in it already.
    const text = "import './a.css';\n\nexport const Page = () => (\n  <div>\n    \n  </div>\n);\n";
    const place = text.indexOf('    \n') + 4;
    const edits = fit(text, place, place, each);
    if (!edits) continue;
    fitted++;
    // Without types, so it may go into a JavaScript file.
    await transform(apply(text, edits), { loader: 'jsx', jsx: 'preserve' }).catch((error) =>
      assert.fail(`${name} ${error}`),
    );
  }
  assert.ok(fitted > 60, `${fitted}`);
  const roots = readFileSync(new URL('../../primitives/src/libraries/brishstack/index.ts', import.meta.url), 'utf8');
  for (const [, list] of roots.matchAll(/^export \{([^}]*)\}/gm))
    for (const name of (list as string).split(',').map((each) => each.trim())) {
      // A type, or a small function such as `today`.
      if (!/^(?:[A-Z]\w*|create\w+)$/.test(name)) continue;
      const slug = found(`import { ${name} } from '@brishstack/primitives';\n<${name}|>`)?.slice(11);
      assert.ok(
        guides.some((each) => each.from === 'primitives' && each.slug === slug),
        `${name}: ${slug}`,
      );
    }
  for (const from of ['ui', 'primitives'] as const) {
    const index = readFileSync(new URL(`../../${from}/src/libraries/brishstack/index.ts`, import.meta.url), 'utf8');
    for (const [, slug] of index.matchAll(/from '\.\/([\w-]+)\/index\.js'/g)) {
      if (['theme', 'theme-scope', 'internal'].includes(slug as string)) continue;
      assert.ok(existsSync(new URL(`../../${from}/docs/${slug}.md`, import.meta.url)), `${from}/${slug}`);
    }
  }
});

test('is quick on a file that is made to be slow', () => {
  const start = performance.now();
  for (const part of [
    `import { a${' '.repeat(4900)}} from 'a';\n`,
    `import ${'/**/'.repeat(9)}`,
    'import {',
    'import { a, ',
    'import ',
    '\nimport ',
    "\nimport { a } from '@brishstack/ui';",
    'const ',
  ]) {
    const text = part.repeat(480_000 / part.length);
    componentAt(text, text.length - 3);
    fit(text, 0, 0, guide(CARD));
  }
  const time = performance.now() - start;
  assert.ok(time < 1500, `${time} ms`);
});
