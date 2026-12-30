import { readFileSync, statSync } from 'node:fs';

/** Above this a file was made by a program, not by hand. */
export const BIG = 2_000_000;

/** A longer page was made by a program, not by hand. */
export const LONG = 500_000;

/** The text of a file, or null. A link in a folder may lead to a device that never ends. */
export function read(file: string): string | null {
  try {
    const found = statSync(file);
    return found.isFile() && found.size < BIG ? readFileSync(file, 'utf8') : null;
  } catch {
    return null;
  }
}
