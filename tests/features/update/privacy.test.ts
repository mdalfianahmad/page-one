// US-006-AC12: the update check and download carry no script content, file name, or identifier.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';
import { launch, updateContext } from './support';

const root = resolve(__dirname, '../../..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');

test('US-006-AC12: the endpoint is one fixed public URL with no placeholders, query, or headers', () => {
  const conf = JSON.parse(read('src-tauri/tauri.conf.json'));
  const updater = conf.plugins.updater;
  expect(updater.endpoints).toEqual(['https://github.com/mdalfianahmad/page-one/releases/latest/download/latest.json']);
  for (const url of updater.endpoints as string[]) {
    // Tauri substitutes {{target}}, {{arch}}, {{current_version}} when present; none are used.
    expect(url).not.toMatch(/\{\{|\?|#/);
  }
  expect(updater.headers).toBeUndefined();
  // The real driver calls the plugin with no options: no headers, no proxy, nothing added to the request.
  const driver = read('src/platform/tauri/updater.ts');
  const checks = [...driver.matchAll(/\bcheck\(([^)]*)\)/g)].map((m) => m[1]);
  expect(checks.length).toBeGreaterThan(0);
  expect(checks.every((args) => args === '')).toBe(true);
  expect(driver).not.toMatch(/headers/);
  expect(driver).not.toMatch(/currentScriptPath|lifecycle|appData|settings/);
});

test('US-006-AC12: with a script open, the feature passes nothing of it to the check or the download', async () => {
  const ctx = await updateContext();
  const scriptPath = '/Users/writer/Scripts/Secret Project.fountain';
  ctx.platform.fs.putScript(scriptPath, 'INT. SECRET LAB - NIGHT\n\nNobody may know.\n');
  ctx.lifecycle.setCurrentScriptPath(scriptPath);
  const calls: unknown[][] = [];
  const check = ctx.platform.updater.check.bind(ctx.platform.updater);
  const download = ctx.platform.updater.download.bind(ctx.platform.updater);
  ctx.platform.updater.offer = { version: '1.0.1', notes: '' };
  ctx.platform.updater.check = async (...args: unknown[]) => {
    calls.push(['check', ...args]);
    return check();
  };
  ctx.platform.updater.download = async (...args: Parameters<typeof download>) => {
    calls.push(['download', ...args.filter((a) => typeof a !== 'function')]);
    return download(...args);
  };
  await launch(ctx);
  expect(calls).toEqual([['check'], ['download', { version: '1.0.1', notes: '' }]]);
  const sent = JSON.stringify(calls);
  for (const secret of ['Secret Project', 'SECRET LAB', 'Nobody may know', 'writer', 'pageone']) expect(sent).not.toContain(secret);
});
