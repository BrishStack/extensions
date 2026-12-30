import assert from 'node:assert/strict';
import { test } from 'node:test';
import { attributes, eventName, htmlAt, mistakesIn, templatesIn } from '../core/templates.ts';

const at = (marked: string): [string, number] => [marked.replace('|', ''), marked.indexOf('|')];
const contents = (text: string) => templatesIn(text).map(({ start, end }) => text.slice(start, end));

test('finds templates, also in the slots of others', () => {
  assert.deepEqual(contents('const a = html`<p>${b}</p>`; const c = svg`<g/>`; x`no`; `no`; w.html`no`'), [
    '<p>${b}</p>',
    '<g/>',
  ]);
  assert.deepEqual(contents('html`<ul>${rows.map((r) => html`<li>${r}</li>`)}</ul>`'), [
    '<ul>${rows.map((r) => html`<li>${r}</li>`)}</ul>',
    '<li>${r}</li>',
  ]);
});

test('is not led astray by quotes, comments and patterns', () => {
  const code = [
    "// don't html`<a>`",
    '/* html`<b>` */',
    "const s = 'html`<c>`', q = \"it's\", r = /['\"`/]/g, n = a / b / c;",
    "return /`/.test(x) || html`<ok>${{ a: '}' }.a}${`x${1}`}</ok>`",
  ].join('\n');
  assert.deepEqual(contents(code), ["<ok>${{ a: '}' }.a}${`x${1}`}</ok>"]);
  assert.deepEqual(contents('html`<p>\\`${1}\\${2}</p>`'), ['<p>\\`${1}\\${2}</p>']);
  assert.deepEqual(contents('html`<p>'), []);
  // After these a slash divides.
  for (const slot of ['w! / 2', 'i++ / 2 / 3', 'a[0]! / 2', 'f()! / 2'])
    assert.deepEqual(
      contents(`html\`<p a="${'$'}{${slot}}">\`; html\`<b>\``),
      [`<p a="${'$'}{${slot}}">`, '<b>'],
      slot,
    );
  assert.deepEqual(contents("x = !/`/.test(y); s = 'a\\\r\n`'; html`<b>`"), ['<b>']);
});

test('gives up on a file that is made to be slow', () => {
  const start = performance.now();
  for (const part of ['html`${', '`${', '/', "'", 'html`', '/*', 'return /', '=/[', "\\'"])
    templatesIn(`html\`\`;${part.repeat(40_000)}`);
  const time = performance.now() - start;
  assert.ok(time < 1500, `${time} ms`);
});

test('gives the template around a place as HTML, with every place where it was', () => {
  const [text, offset] = at('x = html`<ul>${a.map(() => html`<li class=${b}><|</li>`)}\n</ul>`;');
  const html = htmlAt(text, offset);
  assert.equal(html?.length, text.length);
  assert.equal(html?.trim(), '<li class=xxxx><</li>');
  assert.equal(html?.indexOf('<li'), text.indexOf('<li'));
  const outer = htmlAt(...at('html`<ul |a=${x}>\n${html`<li>`}\n</ul>`'));
  assert.match(outer ?? '', /^ {5}<ul a=xxxx>\nx+\n<\/ul> $/);
});

test('gives nothing outside of a tag', () => {
  for (const text of [
    'const a = |1; html`<p>`',
    'html`<p>|</p>`',
    'html`<p a=${|b}>`',
    'html`<p class="a |b">`',
    "html`<p class='|'>`",
    '`<|`',
  ])
    assert.equal(htmlAt(...at(text)), null, text);
  for (const text of ['html`<|`', 'html`</|`', 'html`<p |>`', 'html`<p type="|">`', 'html`<p a=${() => 1} |>`'])
    assert.ok(htmlAt(...at(text)), text);
});

test('offers our own attributes only where one is written', () => {
  assert.deepEqual(attributes(...at('html`<p a="1" cl|>`')), { start: 14, end: 16, given: false });
  assert.deepEqual(attributes(...at('html`<p on:my|>`')), { start: 8, end: 13, given: false });
  // One that is already there stays.
  assert.deepEqual(attributes(...at('html`<p |a=${1}>`')), { start: 8, end: 8, given: false });
  // Only the name is to be replaced: its value stays.
  assert.deepEqual(attributes(...at('html`<p oncl|ick=${f}>`')), { start: 8, end: 15, given: true });
  assert.equal(attributes(...at('html`<p r| ="a">`'))?.given, true);
  for (const text of ['html`<p|>`', 'html`<p a="|">`', 'html`<p a=|>`', 'html`</p |>`', 'html`<p>|`'])
    assert.equal(attributes(...at(text)), null, text);
});

test('writes events as our guides do', () => {
  assert.deepEqual(
    ['onclick', 'onkeydown', 'ondblclick', 'ondrag', 'ondragstart', 'onfocus', 'onmouseup'].map(eventName),
    ['onClick', 'onKeyDown', 'onDblClick', 'onDrag', 'onDragStart', 'onFocus', 'onMouseUp'],
  );
});

test('marks the slot that html would refuse', () => {
  const text =
    "import { html } from '@brishstack/web/html';\nhtml`<p ${a}>${html`<!-- ${b} -->`}</p>`; html`<p>${c}</p>`";
  assert.deepEqual(
    mistakesIn(text).map(({ start, end, message }) => [text.slice(start, end), message]),
    [
      ['${a}', 'A ${…} cannot be in an attribute name.'],
      ['${b}', 'A ${…} cannot be in a comment.'],
    ],
  );
  // Another package may have an `html` of its own.
  for (const other of [
    "import { html } from 'lit'",
    "import { html } from 'lit'; import { render } from '@brishstack/web'",
    "import { html } from 'lit'; // not @brishstack/web",
  ])
    assert.deepEqual(mistakesIn(text.replace(/^.*\n/, `${other}\n`)), [], other);
  const more = text.replace('{ html }', '{\n  mount,\n  html,\n}');
  assert.equal(mistakesIn(more).length, 2);
});
