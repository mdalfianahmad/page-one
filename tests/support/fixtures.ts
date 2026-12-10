import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const FIXTURES = resolve(__dirname, '../../fixtures');
export const fixtureText = (name: string): string => readFileSync(resolve(FIXTURES, name), 'utf8');

/** Every sentence-like run of words (4+ words) in a fixture: used to prove the log never holds script text. */
export function fixtureSentences(name: string): string[] {
  return fixtureText(name)
    .split(/\r?\n/)
    .flatMap((line) => line.split(/(?<=[.!?])\s+/))
    .map((s) => s.replace(/[*_]/g, '').trim())
    .filter((s) => s.split(/\s+/).length >= 4);
}
