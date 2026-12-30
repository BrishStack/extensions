import assert from 'node:assert/strict';
import { test } from 'node:test';
import { colors } from '@brishstack/css/colors';
import { toHex } from '../core/color.ts';

test('writes an oklch colour as every editor can read it', () => {
  // As the browsers give them.
  assert.equal(toHex('oklch(62.796% 0.25768 29.234)'), '#ff0000');
  assert.equal(toHex('oklch(0.51975 0.17686 142.495)'), '#008000');
  assert.equal(toHex('oklch(100% 0 0)'), '#ffffff');
  assert.equal(toHex('oklch(0% 0 none)'), '#000000');
  assert.equal(toHex('oklch(45.201% 0.31321 264.052deg)'), '#0000ff');
});

test('leaves any other colour as it is', () => {
  for (const color of ['#1c6ea8', 'rgb(1 2 3)', 'oklch(50% 0.1 20 / 50%)', 'oklch(from red l c h)'])
    assert.equal(toHex(color), color);
});

test('writes our whole palette', () => {
  for (const [name, value] of colors) if (value.startsWith('oklch(')) assert.match(toHex(value), /^#[\da-f]{6}$/, name);
});
