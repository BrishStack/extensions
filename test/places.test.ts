import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classLists, wordsIn } from '../core/places.ts';

const words = (text: string) => wordsIn(text).map(({ name, sure }) => (sure ? name : `${name}?`));

test('finds the classes in markup, and says which are certain', () => {
  assert.deepEqual(words(`<p class="flex p-4" className='btn'>`), ['flex', 'p-4', 'btn']);
  assert.deepEqual(words(`<p className={on ? 'flex' : "p-4"}>`), ['flex?', 'p-4?']);
  assert.deepEqual(words('<p className={`flex ${on ? "p-4" : ""} btn`}>'), ['flex?', 'p-4?', 'btn?']);
  assert.deepEqual(words(`html\`<p class=\${() => (on() ? 'flex' : 'btn')}>\``), ['flex?', 'btn?']);
  assert.deepEqual(words(`bx('flex', { btn: on }, "p-4")`), ['flex?', 'p-4?']);
});

test('leaves out what is not a class', () => {
  assert.deepEqual(words(`<p data-class="a" :class="b" class={kind === 'cards' ? 'flex' : 'btn'}>`), ['flex?', 'btn?']);
  // A name that is only finished when the page runs.
  assert.deepEqual(words('<p class="bg-${color} flex {{ $more }} p-{{ n }} <?php x() ?> btn">'), ['flex', 'btn']);
  assert.deepEqual(words('const text = "flex"; the class = flex'), []);
});

test('gives the place of each word', () => {
  const text = '<p\n class="flex\n  p-4">';
  for (const { name, start } of wordsIn(text)) assert.equal(text.slice(start, start + name.length), name);
  assert.equal(wordsIn(text).length, 2);
});

test('reads the parts that a template fills in as a program', () => {
  assert.deepEqual(words(`<p class="btn {on ? 'flex' : ''} p-{n} m-2">`), ['btn', 'flex?', 'm-2']);
  assert.deepEqual(words(`<p class="btn {{ $on ? 'flex' : '' }} {!! $more !!} m-2">`), ['btn', 'flex?', 'm-2']);
  // A string of a program that goes on after the quote: nothing in it is certain.
  assert.ok(wordsIn(`'<p class="p-4 ' + (on ? ' flex ' : '') + '">'`).every(({ sure }) => !sure));
  assert.deepEqual(words(`<p class="content-['x'] [&:not([data-a='b'])]:p-1">`), [
    "content-['x']",
    "[&:not([data-a='b'])]:p-1",
  ]);
});

test('gives up on a file that is made to be slow', () => {
  const start = performance.now();
  for (const part of ["class={'", 'class="{{', 'class="<?', 'bx(`${', 'class="${`']) wordsIn(part.repeat(40_000));
  const time = performance.now() - start;
  assert.ok(time < 1500, `${time} ms`);
});

test('is not led astray by a text that is not finished', () => {
  assert.deepEqual(words('<p class="flex'), []);
  assert.deepEqual(words('<p class={flex("a'), []);
  assert.deepEqual(words(`<p class="flex>\n${'x'.repeat(9000)}\n<b class="btn">`), ['btn']);
  assert.deepEqual(words(`${"class={'".repeat(3000)}`), []);
});

test('gives whole lists only, to sort', () => {
  assert.equal(classLists('<p class="flex p-4"><p class="a ${b} c">').length, 1);
  for (const code of [
    `<p class="btn {on ? 'flex p-4 mine' : ''} m-2">`,
    '<p class="p-4 @if($on) flex @endif mine">',
    `<p class="{!! $on ? 'a flex b' : '' !!} p-4">`,
    `'<p class="p-4 ' + (on ? ' flex btn ' : '') + '">'`,
    `'<p class="p-4 ' . $more . ' flex">'`,
  ])
    assert.deepEqual(classLists(code), [], code);
  assert.equal(classLists('<p class="@container @md:flex @container/row p-4">').length, 1);
});
