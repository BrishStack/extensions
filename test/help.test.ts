import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHelp } from '../core/help.ts';

const help = createHelp(
  `@import "@brishstack/css"; @theme { --color-brand: #1c6ea8; } @components { .ticket { padding: 1rem; } }`,
  ['.flexy { color: red }'],
);
/** The text without its `|`, and where that was. */
const at = (marked: string): [string, number] => [marked.replace('|', ''), marked.indexOf('|')];
const labels = (marked: string) => help.complete(...at(marked))?.items.map(({ label }) => label);

test('suggests in a list of classes, and nowhere else', () => {
  assert.ok(labels('<p class="flex md:bg-br|">')?.includes('md:bg-brand'));
  assert.ok(labels('<p class="|">')?.includes('ticket'));
  assert.ok(labels("<p className={on ? 'hov|' : ''}>")?.includes('hover:'));
  assert.equal(labels('<p id="fle|">'), undefined);
  assert.equal(labels('<p>fle|</p>'), undefined);
});

test('replaces the whole word, and keeps the list short', () => {
  const [text, offset] = at('<p class="btn bg-|foo p-4">');
  const found = help.complete(text, offset);
  assert.equal(text.slice(found?.start, found?.end), 'bg-foo');
  assert.ok(found?.items.length && found.items.length <= 200);
  assert.ok(labels('<p class="h|">')?.includes('hover:'), 'variants have a place in a long list');
});

test('suggests a right class that is in no list', () => {
  assert.equal(labels('<p class="p-7|">')?.[0], 'p-7');
  assert.equal(labels('<p class="bg-brand/35|">')?.[0], 'bg-brand/35');
});

test('shows the CSS of a class without the layers around it', () => {
  const found = help.hover(...at('<p class="flex md:p|-4">'));
  assert.equal(found?.name, 'md:p-4');
  assert.match(found?.css ?? '', /^@media \(width >= 48rem\) \{\n {2}\.md\\:p-4 \{\n {4}padding: /);
  assert.match(help.hover(...at('<p class="tic|ket">'))?.css ?? '', /^\.ticket \{\n {2}padding: 1rem;\n\}$/);
  assert.equal(help.hover(...at('<p class="no|pe">')), null);
  assert.equal(help.hover(...at('<p clas|s="flex">')), null);
});

test('finds the colours', () => {
  const text = `<p class="p-4 bg-brand/50" className={x ? 'text-brand' : ''}>`;
  assert.deepEqual(
    help.colors(text).map(({ start, end, color }) => [text.slice(start, end), color]),
    [
      ['bg-brand/50', { value: '#1c6ea8', alpha: 0.5 }],
      ['text-brand', { value: '#1c6ea8', alpha: 1 }],
    ],
  );
});

test('marks a misspelt class only when it is sure', () => {
  const text = `<p class='ticket flexx flexy group mine bg-\${x}' className={x ? 'flexx' : ''}>`;
  const found = help.mistakes(text);
  assert.deepEqual(
    found.map(({ start, end, suggestion }) => [text.slice(start, end), suggestion]),
    [['flexx', 'flex']],
  );
});

test('leaves a plain word alone, and what HTML writes in another way', () => {
  assert.deepEqual(help.mistakes('<p class="columns cards links md:badges [&amp;_a]:px-3">'), []);
});

test('knows a class that the same file has a rule for', () => {
  const page = '<p class="tablet flexx"></p><style>.tablet {}</style>';
  assert.deepEqual(
    help.mistakes(page).map(({ suggestion }) => suggestion),
    ['flex'],
  );
});

test('marks nothing when the stylesheet of the project is not known', () => {
  const blind = createHelp();
  assert.deepEqual(blind.mistakes('<p class="flexx">'), []);
  assert.ok(blind.hover('<p class="flex">', 11));
});

test('sorts, and keeps lines and spaces as they are', () => {
  const text = '<p class="p-4\n  mine flex"><p class="flex p-4">';
  const edits = help.sort(text);
  assert.deepEqual(edits, [{ start: 10, end: 25, text: 'mine\n  flex p-4' }]);
  assert.deepEqual(help.sort(text, 30, 40), []);
});

test('is quick on a big page', () => {
  const text = '<p class="flex md:p-4 bg-brand hover:text-brand mine">x</p>\n'.repeat(2000);
  help.complete(text, 12);
  const start = performance.now();
  help.complete(text, text.length - 12);
  const typed = performance.now() - start;
  help.mistakes(text);
  help.colors(text);
  const all = performance.now() - start;
  // Far above what it takes (about 10 and 40 ms), as other programs run beside it.
  assert.ok(typed < 150 && all < 600, `${typed} ms to suggest, ${all} ms for all`);
});
