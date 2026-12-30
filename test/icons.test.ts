import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import * as set from '@brishstack/icons/set';
import { createIcons, picture } from '../core/icons.ts';

const names = readdirSync(new URL('../../icons/svg/stroke', import.meta.url)).map((file) => file.slice(0, -4));
const icons = createIcons(names);
const at = (marked: string): [string, number] => [marked.replace('|', ''), marked.indexOf('|')];
const found = (marked: string) => {
  const icon = icons.at(...at(marked));
  return icon && `${icon.variant}/${icon.name}`;
};

test('finds an icon in each way to write one', () => {
  assert.equal(found('<bs-icon size="2" name="tra|sh" variant="fill">'), 'fill/trash');
  assert.equal(found('<Icon name="arrow-|up" />'), 'stroke/arrow-up');
  assert.equal(found('<Arrow|UpIcon variant="fill" />'), 'fill/arrow-up');
  assert.equal(found("import { trash, arrow|Up } from '@brishstack/icons/set'"), 'stroke/arrow-up');
  assert.equal(found("import { Trash|Icon } from '@brishstack/icons/jsx'"), 'stroke/trash');
  assert.equal(found("'@brishstack/icons/svg/fill/tra|sh.svg'"), 'fill/trash');
});

test('finds none elsewhere', () => {
  for (const text of ['<input name="tra|sh">', 'const tra|sh = 1', '<bs-icon name="no|pe">', '<bs-ic|on name="trash">'])
    assert.equal(found(text), null, text);
});

test('knows every icon of the set by its name in a program', () => {
  const missing = Object.keys(set).filter((name) => !icons.at(`import { ${name} } from '@brishstack/icons/set'`, 9));
  assert.deepEqual(missing, []);
});

test('says where the name of an icon goes', () => {
  assert.deepEqual(icons.typedAt(...at('<bs-icon name="tr|a">')), { start: 15, end: 18, variant: 'stroke' });
  assert.deepEqual(icons.typedAt(...at('<Icon variant="fill" name="|">')), { start: 27, end: 27, variant: 'fill' });
  assert.equal(icons.typedAt(...at('<input name="tr|">')), null);
});

test('draws a picture in one colour', () => {
  const url = picture('<svg xmlns="x" viewBox="0 0 24 24" stroke="currentColor"></svg>', '#fff', 48);
  const svg = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64').toString();
  assert.equal(svg, '<svg width="48" height="48" xmlns="x" viewBox="0 0 24 24" stroke="#fff"></svg>');
});
