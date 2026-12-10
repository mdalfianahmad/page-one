import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';
import { checks } from '../../src/app/registries';
import { runChecks } from '../../src/selftest/runner';
import { createFakePlatform } from '../../src/platform/fake';

test('US-095-AC3: every file in src/selftest/checks is a registered check, with no shared list', async () => {
  const onDisk = readdirSync(resolve(__dirname, '../../src/selftest/checks')).filter((n) => n.endsWith('.ts'));
  const registered = checks();
  expect(registered.map((c) => c.file).sort()).toEqual(onDisk.sort());
  expect(new Set(registered.map((c) => c.name)).size).toBe(registered.length);
  // The runner runs what the registry collected, and only that.
  const results = await runChecks(registered, { platform: createFakePlatform(), forceFail: false });
  expect(results.map((r) => r.name)).toEqual(registered.map((c) => c.name));
});

test('US-095-AC3: a failing check is reported with its detail and does not stop the others', async () => {
  const results = await runChecks(
    [
      { name: 'a', run: () => { throw new Error('broken'); } },
      { name: 'b', run: async () => {} },
    ],
    { platform: createFakePlatform(), forceFail: false },
  );
  expect(results).toEqual([
    { name: 'a', pass: false, detail: 'broken' },
    { name: 'b', pass: true, detail: '' },
  ]);
});
