// Reads the guides of `ui`, `primitives` and `editor`, and the blocks of the ui site, from the folders beside this repository.
import { readdirSync, readFileSync } from 'node:fs';
import { blocksOf, type Guide, guideOf } from '../core/guides.ts';

const beside = (path: string) => new URL(`../../${path}`, import.meta.url);
const text = (path: string) => readFileSync(beside(path), 'utf8').replaceAll('\r\n', '\n');

const NOT_ABOUT_A_NAME = ['keyboard.md', 'look.md', 'not-working.md', 'releasing.md', 'start.md'];

export const allGuides = (): Guide[] => [
  ...blocksOf('blocks', text('docs/sites/ui/pages/blocks.md')),
  ...blocksOf('layouts', text('docs/sites/ui/pages/layouts.md')),
  ...(['ui', 'primitives'] as const).flatMap((from) =>
    readdirSync(beside(`${from}/docs`))
      .filter((file) => file.endsWith('.md') && !['releasing.md', 'commands.md', 'theming.md'].includes(file))
      .map((file) => guideOf(from, file.slice(0, -3), text(`${from}/docs/${file}`))),
  ),
  // Only to point at: its examples are not parts to insert.
  ...readdirSync(beside('editor/docs'))
    .filter((file) => file.endsWith('.md') && !NOT_ABOUT_A_NAME.includes(file))
    .map((file) => ({ ...guideOf('editor', file.slice(0, -3), text(`editor/docs/${file}`)), code: '' })),
];
