import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isStylesheet, join, nearest, usesOf } from '../core/project.ts';

test('reads from package.json which of our packages a project has', () => {
  const none = {
    css: false,
    icons: false,
    js: false,
    ui: false,
    primitives: false,
    store: false,
    router: false,
    press: false,
    editor: false,
    tailwind: false,
  };
  assert.deepEqual(usesOf('{"dependencies":{"@brishstack/css":"1"},"devDependencies":{"tailwindcss":"4"}}'), {
    css: true,
    icons: false,
    js: false,
    ui: false,
    primitives: false,
    store: false,
    router: false,
    press: false,
    editor: false,
    tailwind: true,
  });
  assert.deepEqual(usesOf('{"name":"@brishstack/icons"}'), { ...none, icons: true });
  for (const name of ['js', 'web']) assert.equal(usesOf(`{"dependencies":{"@brishstack/${name}":"1"}}`).js, true);
  assert.equal(join(usesOf('{"dependencies":{"@brishstack/primitives":"1"}}'), '/w', null)?.primitives, true);
  assert.equal(usesOf('{"dependencies":{"@brishstack/store":"1"}}').store, true);
  for (const name of ['router', 'press', 'editor'] as const)
    assert.equal(join(usesOf(`{"dependencies":{"@brishstack/${name}":"1"}}`), '/w', null)?.[name], true);
  // ui brings css with it.
  assert.deepEqual(usesOf('{"dependencies":{"@brishstack/ui":"1"}}'), { ...none, css: true, ui: true });
  for (const wrong of ['', '{', '[]', 'null', '{"dependencies":null}']) assert.deepEqual(usesOf(wrong), none);
});

test('knows a stylesheet that starts our css', () => {
  assert.ok(isStylesheet('/* x */ @import "@brishstack/css";'));
  assert.ok(isStylesheet("@import '@brishstack/css' prefix(bs);"));
  assert.ok(!isStylesheet('@import "@brishstack/css/presets/tailwind-colors.css";'));
  assert.ok(!isStylesheet('.a { color: red }'));
  assert.ok(!isStylesheet('/* needs @import "@brishstack/css" */ .a { color: red }'));
});

test('joins what a package has with what the folder above it has', () => {
  const all = {
    css: false,
    icons: false,
    js: false,
    ui: false,
    primitives: false,
    store: false,
    router: false,
    press: false,
    editor: false,
    tailwind: false,
  };
  const root = join({ ...all, css: true, tailwind: true }, '/w', null);
  assert.deepEqual(root, {
    css: true,
    icons: false,
    js: false,
    ui: false,
    primitives: false,
    store: false,
    router: false,
    press: false,
    editor: false,
    tailwind: true,
    folder: '/w',
    near: '/w',
  });
  // The stylesheets are where css is, the icons are installed near the file.
  assert.deepEqual(join({ ...all, icons: true }, '/w/web', root), {
    css: true,
    icons: true,
    js: false,
    ui: false,
    primitives: false,
    store: false,
    router: false,
    press: false,
    editor: false,
    tailwind: true,
    folder: '/w',
    near: '/w/web',
  });
  assert.equal(join(all, '/w/api', root), root);
  assert.equal(join(null, '/w/api', null), null);
});

test('takes the stylesheet nearest to a file', () => {
  const all = ['/w/a/app.css', '/w/b/src/style.css', '/w/shared.css'];
  assert.equal(nearest('/w/b/src/pages/x.tsx', all), '/w/b/src/style.css');
  assert.equal(nearest('/w/a/src/x.tsx', all), '/w/a/app.css');
  assert.equal(nearest('/w/c/x.tsx', all), '/w/shared.css');
  assert.equal(nearest('/w/c/x.tsx', []), undefined);
});
