import assert from 'node:assert/strict';
import { test } from 'node:test';
import { transform } from 'esbuild';
import { nameOf, wordAt, wordOf, words } from '../core/words.ts';
import { allGuides } from '../vscode/guides.mts';

const typed = (marked: string) => {
  const text = marked.replace('|', '');
  const start = wordAt(text, marked.indexOf('|'));
  return start === null ? null : text.slice(start, marked.indexOf('|'));
};

test('sees a short word that is being typed', () => {
  for (const [text, word] of [
    ['bs-|', 'bs-'],
    ['  bs-card|', 'bs-card'],
    ['<div>bs-ca|</div>', 'bs-ca'],
    ['f(bs-|)', 'bs-'],
    ["import 'a';\nbs-two-w|", 'bs-two-w'],
    ['html`<p>${bs-|}`', 'bs-'],
    // At the first letter VS Code asks, and not again when nothing is offered.
    ['b|', 'b'],
    ['  bs|', 'bs'],
    ['x = `a ${bs-|} c`', 'bs-'],
    ['/* a */ bs-|', 'bs-'],
    ["f('a'); bs-|", 'bs-'],
    ['return bs|', 'bs'],
    ['export default bsc|', 'bsc'],
    ['<div>bsform|</div>', 'bsform'],
    ['routes: [bsrt|]', 'bsrt'],
    ['bsrouter|', 'bsrouter'],
  ] as const)
    assert.equal(typed(text), word, text);
});

test('stays out of names, texts in quotes and html templates', () => {
  for (const text of [
    'bu|',
    'abs|',
    '<bs|',
    'x.b|',
    '"bss|"',
    'bs1|',
    // A new name.
    'const b|',
    'let bs|',
    'function bsc|',
    'type b|',
    'import bs|',
    'import { b|',
    'import { a as b|',
    // Comments and texts over several lines.
    '/*\n bs-|\n*/',
    '/** Of\n * bs-| */',
    '/* bs-|',
    '<p>{/* bs-| */}</p>',
    'x = `\nbs-|\n`',
    'css`\n bs-|\n`',
    'html`\n<p> bs-|',
    'x = `a ${b} bs-|`',
    "'it\\'s bs-|'",
    "'a\\\n bs-|'",
    '<bs-|',
    '</bs-|',
    'jobs-|',
    'a.bs-|',
    'class="flex bs-|"',
    "'bs-|",
    'html`<p>bs-|`',
    '// bs-|',
  ])
    assert.equal(typed(text), null, text);
});

test('has a word of its own for each block', () => {
  const all = [
    ...allGuides()
      .filter(({ code }) => code)
      .map(wordOf),
    ...words('typescriptreact', 'X').map(({ word }) => word),
  ];
  const short = words('typescriptreact', 'X').map((each) => each.short);
  assert.equal(
    short.toSorted().join(' '),
    'bsc bsce bscl bscp bsctx bse bsf bsform bslink bsm bsmo bsr bsrouter bsrt bss bssend bssh bsst bssw',
  );
  assert.equal(new Set(all).size, all.length);
  for (const word of ['bs-card', 'bs-sign-in', 'bs-dialog-primitive', 'bs-signal']) assert.ok(all.includes(word), word);
  for (const word of all) assert.match(word, /^bs-[a-z\d-]+$/);
});

test('writes right code, for files with JSX and without', async () => {
  for (const language of ['typescriptreact', 'javascriptreact', 'typescript', 'javascript'] as const)
    for (const { word, code, imports } of words(language, 'OrderList')) {
      const plain = code.replace(/\$\{\d:([^}]*)\}|\$\d/g, '$1').replaceAll('\\$', '$');
      const loader = ({ typescriptreact: 'tsx', typescript: 'ts', javascriptreact: 'jsx', javascript: 'js' } as const)[
        language
      ];
      await transform(plain, { loader, jsx: 'preserve' }).catch((error) => assert.fail(`${language} ${word} ${error}`));
      for (const { names } of imports) for (const { name } of names) assert.ok(plain.includes(name), word);
    }
  const code = (language: string, short: string) =>
    words(language, 'OrderList').find((each) => each.short === short)?.code;
  assert.equal(code('typescript', 'bsf'), undefined);
  assert.equal(code('typescript', 'bslink'), undefined);
  assert.match(code('typescript', 'bsrt') ?? '', /^route\('\/\$1', \{ view:/);
  assert.match(code('typescriptreact', 'bsce') ?? '', /^export default function \$\{1:OrderList\}\(\)/);
  assert.match(code('javascript', 'bsc') ?? '', /return html`/);
  assert.match(code('typescript', 'bssend') ?? '', /SubmitEvent/);
  for (const short of ['bssend', 'bscp', 'bsctx'])
    assert.doesNotMatch(code('javascriptreact', short) ?? '', /SubmitEvent|: \{|\?:/, short);
  assert.ok(
    !words('javascriptreact', 'X').some(({ imports }) => imports.some(({ names }) => names.some(({ type }) => type))),
  );
});

// Those of `router` are only seen by the test in VS Code: it is not installed here.
test('takes only names that js has', async () => {
  const has: Record<string, object> = {
    '@brishstack/js': await import('@brishstack/js'),
    '@brishstack/store': await import('@brishstack/store'),
    '@brishstack/js/async': await import('@brishstack/js/async'),
    '@brishstack/web/html': await import('@brishstack/web/html'),
  };
  for (const language of ['typescriptreact', 'javascript'])
    for (const { imports } of words(language, 'X'))
      for (const { source, names } of imports.filter(({ source }) => source !== '@brishstack/router'))
        for (const { name, type } of names) if (!type) assert.ok(name in (has[source] ?? {}), `${source} ${name}`);
});

test('names a component after its file', () => {
  for (const [file, name] of [
    ['/w/src/OrderList.tsx', 'OrderList'],
    ['/w/src/order-list.tsx', 'OrderList'],
    ['/w/src/order_list.test.jsx', 'OrderList'],
    ['/w/src/order-list/index.tsx', 'OrderList'],
    ['C:\\w\\orders\\index.js', 'Orders'],
    ['/w/src/404.tsx', 'Name'],
    ['/w/src/[id].tsx', 'Id'],
    ['index.tsx', 'Name'],
  ] as const)
    assert.equal(nameOf(file), name, file);
});
