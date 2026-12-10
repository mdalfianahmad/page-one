// The `export` self-test check also exports late-shift as plain text with the line endings of the
// operating system the native side reports, so the in-app run on the macOS and Windows CI runners shows
// LF and CRLF respectively. Here the fake window driver stands in for the native `app_build_info`.
import { expect, test, vi } from 'vitest';
import exportCheck from '../../../src/selftest/checks/export';
import { createFakePlatform } from '../../../src/platform/fake';

vi.mock('../../../src/features/export/fonts', async () => {
  const { nodeFonts } = await import('./support');
  return { bundledPdfFonts: async () => nodeFonts() };
});

test('US-081-AC3: the export self-test check writes the text export with the line endings of the reported platform', async () => {
  const platform = createFakePlatform();
  platform.window.osName = 'windows';
  expect(await exportCheck.run({ platform, forceFail: false })).toContain('text: windows line endings CRLF');
  platform.window.osName = 'macos';
  expect(await exportCheck.run({ platform, forceFail: false })).toContain('text: macos line endings LF');
}, 30_000);
