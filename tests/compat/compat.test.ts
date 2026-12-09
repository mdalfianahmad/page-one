import { ESLint } from 'eslint';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';
import { BUILD_TARGETS } from '../../vite.config';

const ROOT = resolve(__dirname, '../..');

async function scan(code: string) {
  const eslint = new ESLint({ cwd: ROOT, overrideConfigFile: resolve(__dirname, 'eslint.compat.config.js') });
  const [result] = await eslint.lintText(code, { filePath: resolve(ROOT, 'dist/assets/planted.js') });
  return result!.messages.map((m) => m.message);
}

test('US-095-AC5: the production build targets Safari 15.4 and Chromium 110', () => {
  expect(BUILD_TARGETS).toEqual(['safari15.4', 'chrome110']);
});

test('US-095-AC5: the scan fails on a planted newer API and passes code the oldest engines run', async () => {
  expect(await scan('const g = Object.groupBy([1, 2], (x) => x); export { g };')).not.toEqual([]);
  expect(await scan('const p = Promise.withResolvers(); export { p };')).not.toEqual([]);
  expect(await scan('const s = new CompressionStream("gzip"); export { s };')).not.toEqual([]);
  expect(await scan('const a = [3, 1].toSorted(); export { a };')).not.toEqual([]);
  expect(await scan('const c = structuredClone({ a: 1 }); export { c };')).toEqual([]);
});

test('US-095-AC5: the scan fails on syntax newer than the oldest engines', async () => {
  const messages = await scan('using res = open(); export { res };');
  expect(messages.join(' ')).toMatch(/Parsing error/);
});
