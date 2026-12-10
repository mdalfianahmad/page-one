import { expect, test } from 'vitest';
import layoutCheck from '../../../src/selftest/checks/layout';
import { createFakePlatform } from '../../../src/platform/fake';

test('US-041-AC2: the layout self-test check passes in Node with the same pages the app checks', async () => {
  expect(layoutCheck.name).toBe('layout-engine');
  const detail = await layoutCheck.run({ platform: createFakePlatform(), forceFail: false });
  expect(detail).toMatch(/^2 pages, \d+ lines$/);
});
