import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { read } from '../../../src/core/fountain';
import { layout } from '../../../src/core/layout';
import { isEncodingError } from '../../../src/core/model';
import type { Doc } from '../../../src/core/model';
import { checks } from '../../../src/app/registries';
import { createFakePlatform } from '../../../src/platform/fake';
import { goldenHash } from '../layout/golden';

// Fixture goldens (PRD: Page layout). Node computes with node:crypto and W-B's hash helper; the
// `core-integration` self-test check computes the same values in each browser engine and the built app.

const root = new URL('../../../', import.meta.url);
const fixture = (name: string): Doc => {
  const d = read(readFileSync(new URL(`fixtures/${name}.fountain`, root)));
  if (isEncodingError(d)) throw new Error(d.message);
  return d;
};
const golden = (name: string) => {
  const url = new URL(`tests/golden/fixtures/${name}.json`, root);
  expect(existsSync(url), `committed golden tests/golden/fixtures/${name}.json`).toBe(true);
  return JSON.parse(readFileSync(url, 'utf8'));
};

describe('fixture goldens in Node', () => {
  test('US-040-AC4: the serialised layout of late-shift.fountain has the SHA-256 of the committed golden file (Node)', () => {
    const g = golden('late-shift');
    const d = fixture('late-shift');
    expect(d.paper).toBe('letter');
    const { pages } = layout(d, { paper: g.paper });
    expect(g.paper).toBe('letter');
    expect(pages.length).toBe(g.pageCount);
    expect(goldenHash(pages)).toBe(g.sha256);
    expect(g.sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  test('US-041-AC4: feature-120.fountain gives the page count and first line of every page in the committed golden file (Node)', () => {
    const g = golden('feature-120');
    const d = fixture('feature-120');
    expect(d.paper).toBe(g.paper);
    const { pages } = layout(d, { paper: g.paper });
    expect(pages.length).toBe(g.pageCount);
    expect(pages.map((p) => p.lines[0]?.text ?? '')).toEqual(g.firstLines);
    expect(g.firstLines).toHaveLength(g.pageCount);
    expect(g.firstLinesSha256).toBe(createHash('sha256').update(g.firstLines.join('\n'), 'utf8').digest('hex'));
  });

  test('US-041-AC4: feature-120.fountain lays out to exactly 120 US Letter pages through src/core/layout (PRD: Fixtures)', () => {
    const d = fixture('feature-120');
    expect(d.paper).toBe('letter');
    expect(layout(d, { paper: 'letter' }).pages.length).toBe(120);
    expect(golden('feature-120').pageCount).toBe(120);
  });

  test('US-040-AC4: the core-integration self-test check reports the golden hash; US-041-AC4: and the golden page count and first lines', async () => {
    const check = checks().find((c) => c.name === 'core-integration');
    expect(check?.file).toBe('core.ts');
    const lateShift = golden('late-shift');
    const feature = golden('feature-120');
    const detail = await check!.run({ platform: createFakePlatform(), forceFail: false });
    expect(detail).toContain(`late-shift sha256 ${lateShift.sha256}`);
    expect(detail).toContain(`feature-120 ${feature.pageCount} pages, first lines sha256 ${feature.firstLinesSha256}`);
  });
});
