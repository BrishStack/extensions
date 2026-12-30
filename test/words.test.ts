import assert from 'node:assert/strict';
import { test } from 'node:test';
import { transform } from 'esbuild';
import { wordAt, wordOf, words } from '../core/words.ts';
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
  ] as const)
    assert.equal(typed(text), word, text);
});

test('stays out of names, texts in quotes and html templates', () => {
  for (const text of [
    'b|',
    'bs|',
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
    ...words('typescriptreact').map(({ word }) => word),
  ];
  assert.equal(new Set(all).size, all.length);
  for (const word of ['bs-card', 'bs-sign-in', 'bs-dialog-primitive', 'bs-signal']) assert.ok(all.includes(word), word);
  for (const word of all) assert.match(word, /^bs-[a-z\d-]+$/);
});

test('writes right code, for files with JSX and without', async () => {
  for (const language of ['typescriptreact', 'javascriptreact', 'typescript', 'javascript'])
    for (const { word, code, imports } of words(language)) {
      const plain = code.replace(/\$\{\d:(\w*)\}|\$\d/g, '$1').replaceAll('\\$', '$');
      const loader = language.endsWith('react') ? 'jsx' : 'js';
      await transform(plain, { loader, jsx: 'preserve' }).catch((error) => assert.fail(`${language} ${word} ${error}`));
      for (const { names } of imports) for (const { name } of names) assert.ok(plain.includes(name), word);
    }
  assert.ok(!words('typescript').some(({ word }) => word === 'bs-for'));
});

test('takes only names that js has', async () => {
  const has: Record<string, object> = {
    '@brishstack/js': await import('@brishstack/js'),
    '@brishstack/js/async': await import('@brishstack/js/async'),
    '@brishstack/web/html': await import('@brishstack/web/html'),
  };
  for (const language of ['typescriptreact', 'javascript'])
    for (const { imports } of words(language))
      for (const { source, names } of imports)
        for (const { name } of names) assert.ok(name in (has[source] ?? {}), `${source} ${name}`);
});
