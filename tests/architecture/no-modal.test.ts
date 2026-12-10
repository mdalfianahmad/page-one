import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { expect, test } from 'vitest';

const SRC = resolve(__dirname, '../../src');
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
  });
}

test('US-094-AC4: no feature shows a modal dialog of its own; only OS file dialogs are modal', () => {
  const modal = /<dialog\b|\.showModal\s*\(|aria-modal|role=["']dialog["']|role=["']alertdialog["']|\b(?:window\.)?(?:alert|confirm|prompt)\s*\(/;
  const offenders = files(SRC)
    // The dialog driver wraps the operating system file dialogs, the one allowed modal surface.
    .filter((f) => !relative(SRC, f).startsWith(join('platform', 'tauri', 'dialog')))
    .filter((f) => modal.test(readFileSync(f, 'utf8')))
    .map((f) => relative(SRC, f));
  expect(files(SRC).length).toBeGreaterThan(10);
  expect(offenders).toEqual([]);
});
