import assert from 'node:assert/strict';
import { test } from 'node:test';
import { complete, explain, fileAt, filesIn, isAddress, mistakes } from '../core/press.ts';

/** The place of `|`, and the text without it. */
const split = (text: string): [string, number] => [text.replace('|', ''), text.indexOf('|')];
const names = (text: string) => complete(...split(text))?.items.map(({ label }) => label) ?? null;

test('suggests page settings at the top', () => {
  assert.deepEqual(names('---\n|\n---\n'), ['title', 'description', 'home']);
  assert.deepEqual(names('---\ntitle: Hot\nde|\n---\n# A'), ['description', 'home']);
  // The block is not closed yet.
  assert.deepEqual(names('---\ntitle: Hot\n|'), ['description', 'home']);
  assert.deepEqual(names('---\r\nhome: |\r\n---\r\n'), ['true']);
  for (const none of ['|', '---\ntitle: a|\n---', '# A\n---\n|\n---', '---\ntitle: a\n---\n|', '---\nSome text\n|'])
    assert.equal(names(none), null, none);
});

test('suggests words after the language of a block', () => {
  const plain = ['mark', 'add', 'remove', 'tab', 'from', 'check=no'];
  assert.deepEqual(names('```ts |\n```'), ['live', 'live=frame', 'live=only', ...plain]);
  assert.deepEqual(names('```tsx live |\n```'), ['height', ...plain]);
  assert.deepEqual(names('```tsx live=only |\n```'), ['height', ...plain.filter((name) => name !== 'tab')]);
  assert.deepEqual(names('- a\n\n  ```sh ta|\n  ```'), ['mark', 'add', 'remove', 'tab', 'from']);
  assert.deepEqual(names('````md mark=1 tab="a b" |'), ['add', 'remove', 'from']);
  for (const none of [
    '```ts|\n```',
    '```|',
    '```ts\n|\n```',
    '``` ts tab=|',
    '```ts tab="Yarn |',
    '`ts |`',
    '````md\n```ts |\n```\n````',
    '```ts\n```ts |',
  ])
    assert.equal(names(none), null, none);
  // With a place to go to after it, VS Code would keep the Tab key for that.
  for (const { insert } of complete(...split('```ts live |'))?.items ?? []) assert.doesNotMatch(insert, /\$[1-9]/);
  const [text, offset] = split('```ts li| height=3\n```');
  const found = complete(text, offset);
  assert.equal(text.slice(found?.start, found?.end), 'li');
});

test('explains a setting and a word', () => {
  const at = (text: string) => explain(...split(text));
  assert.match(at('---\nho|me: true\n---')?.text ?? '', /first page/);
  assert.match(at('```tsx a.tsx li|ve\n```')?.text ?? '', /above its code/);
  assert.match(at('```tsx live=on|ly\n```')?.text ?? '', /not show its code/);
  assert.match(at('```tsx live hei|ght=30\n```')?.text ?? '', /206/);
  for (const none of [
    '```li|ve\n```',
    '```tsx src/li|ve.ts\n```',
    '---\nau|thor: x\n---',
    'ho|me: true',
    '```ts\nli|ve\n```',
  ])
    assert.equal(at(none), null, none);
});

test('knows the file of a block', () => {
  const text = '```tsx live from="my%20files/roast.tsx"\n```\n```ts from=\n```\n````md\n```ts from=no.ts\n```\n````';
  assert.deepEqual(
    filesIn(text).map(({ path, start, end }) => [path, text.slice(start, end)]),
    [['my files/roast.tsx', 'from="my%20files/roast.tsx"']],
  );
  assert.equal(fileAt(text, text.indexOf('roast'))?.path, 'my files/roast.tsx');
  assert.equal(fileAt(text, 3), null);
});

test('says what the build would refuse', () => {
  const wrong = (text: string) => mistakes(text).map(({ start, end, message }) => [text.slice(start, end), message]);
  assert.deepEqual(wrong('---\ntitle: >\nhome: yes\nauthor: [a]\n---\n```sh live\n```'), [
    ['title: >', 'Write "title" as text on one line.'],
    ['home: yes', '"home" can only be true or false.'],
    ['live', '"live" works with tsx, ts, jsx and js.'],
  ]);
  const cases = {
    'live=big': '"live" can only be "live", "live=frame" or "live=only".',
    'height=3em': '"height" must be a number, such as height=300.',
    'from=': '"from" must name a file, such as from=./button.tsx.',
    'check=yes': '"check" can only be "check=no".',
    'mark=a': '"mark" must be lines, such as 1,3-5.',
    'add=2-9': '"add" names a line that is not there.',
    'remove=2-1': '"remove" names a line that is not there.',
  };
  for (const [word, message] of Object.entries(cases))
    assert.deepEqual(wrong(`\`\`\`ts ${word}\na\nb\n\`\`\``), [[word, message]]);
  assert.deepEqual(wrong('```ts live=only tab=a\n```'), [
    ['tab=a', '"live=only" shows no code, so it cannot be a tab.'],
  ]);
});

test('leaves what is right, and what is for other tools', () => {
  for (const text of [
    '---\ntitle: "a: b" # c\ndescription:\nhome: true\n---\n',
    "---\ntitle: 'It''s'\n---\n",
    '---\nSome: text\nand more\n---\nhome: maybe',
    '```tsx src/a.tsx live height=300 mark=1,2-3 tab="Yarn 4" from=a.tsx check=no\na\nb\nc\n```',
    '```js {1,3} title="x" showLineNumbers\n```',
    '````md\n```sh live\n```\n````',
    '> ```ts mark=2\n> a\n> b\n> ```',
    // Not a block for the build either.
    '<!--\n```sh live\n```\n-->',
    'Text\n\n    ```sh live\n    ```',
    '- a\n\n      ```sh live\n      ```',
    '```md mark=6\na\n    ```\nb\nc\nd\ne\n```',
    '```diff mark=4\na\n- ```\nb\nc\n```',
    '```md mark=4\na\n> ```\nb\nc\n```',
    '---\ntitle: a\n  ```sh live\n---\n',
    // Still being written: how many lines it gets is not known.
    '```ts mark=9\na',
  ])
    assert.deepEqual(mistakes(text), [], text);
});

test('finds a block after one that ends with its quote or list', () => {
  for (const before of [
    '> ```md\n> a\n\n',
    '- ```md\n  a\n\n',
    '1. a\n   - b\n\n     ```md\n     ```\n',
    '<!-- a -->\n',
  ])
    assert.equal(mistakes(`${before}\`\`\`ts mark=9\na\n\`\`\``).length, 1, before);
});

test('never looks at another computer', () => {
  for (const path of ['//host/a.tsx', '\\\\host\\a.tsx', '/\\host/a', 'file://host/a', 'C:a'])
    assert.ok(isAddress(path), path);
  for (const path of ['./a.tsx', '../b/a.tsx', '/a.tsx', 'a.tsx']) assert.ok(!isAddress(path), path);
});

test('is quick with a file that was made to be slow', () => {
  for (const part of [
    '```ts live\n',
    '~~~\n',
    '> ',
    '```ts "',
    '-'.repeat(9),
    '```ts mark=1,1,1,1\n```\n',
    'a="'.repeat(9),
  ]) {
    const text = part.repeat(400_000 / part.length);
    const start = performance.now();
    mistakes(text);
    complete(text, text.length);
    mistakes(`\`\`\`ts ${text}`);
    mistakes(`\`\`\`ts ${'tab=a '.repeat(60_000)}`);
    mistakes(`\`\`\`ts mark=1-999999999\n\`\`\`\n`);
    const time = performance.now() - start;
    assert.ok(time < 1500, `${part}: ${Math.round(time)} ms`);
  }
});
