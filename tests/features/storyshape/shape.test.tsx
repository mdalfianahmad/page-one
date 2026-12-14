// @vitest-environment jsdom
// US-057: the story shape strip.
import { act, cleanup, fireEvent, within } from '@testing-library/react';
import { formatEighths } from '../../../src/core/derive';
import { afterEach, expect, test, vi } from 'vitest';
import { derived, late, openOutline } from '../outline/support';
import { card } from '../outline-moves/support';
import { minBlockWidth, PX_PER_EIGHTH } from '../../../src/features/storyshape/scale';
import { blocks, groups, strip } from './support';

afterEach(cleanup);

const S = derived(late).scenes;

test('US-057-AC1: each scene is one block whose width is proportional to its length in eighths of a page, never narrower than its number needs', async () => {
  await openOutline();
  const b = blocks();
  expect(b).toHaveLength(S.length);
  // One scale for the whole strip: a fixed width per eighth, with a floor that fits the longest scene
  // number (real widths are measured in the browser test).
  const floor = minBlockWidth(S.length);
  expect(floor).toBeGreaterThan(0);
  b.forEach((el, i) => {
    expect(el.style.width).toBe(`${Math.max(floor, S[i]!.eighths * PX_PER_EIGHTH)}px`);
    expect(el.style.flex).toBe('0 0 auto');
  });
  expect(new Set(S.map((s) => s.eighths)).size).toBeGreaterThan(1);
  // The floor grows with the number of digits in the last scene number.
  expect(minBlockWidth(237)).toBeGreaterThan(minBlockWidth(53));
  expect(minBlockWidth(53)).toBeGreaterThan(minBlockWidth(9));
});

test('US-057-AC2: blocks are grouped by beat; beats with no scenes show a fixed-width dashed gap', async () => {
  await openOutline();
  const { beats, scenes } = derived(late);
  const g = groups();
  expect(g).toHaveLength(beats.length);
  g.forEach((group, i) => {
    const b = beats[i]!;
    const inGroup = [...group.querySelectorAll<HTMLElement>('.shape-scene')].map((e) => e.textContent);
    expect(inGroup).toEqual(b.sceneIds.map((id) => String(scenes.find((s) => s.id === id)!.number)));
    const gap = group.querySelector<HTMLElement>('.shape-gap');
    if (b.sceneIds.length === 0) {
      expect(gap).not.toBeNull();
      expect(gap!.getAttribute('aria-label')).toBe(`Beat ${b.number}, no scenes`);
      expect(group.style.flex).toBe('0 0 56px');
      expect(gap!.style.borderStyle).toBe('dashed');
    } else {
      expect(gap).toBeNull();
    }
  });
  // Two beats in late-shift have no scenes: both gaps are the same fixed width.
  expect(g.filter((x) => x.querySelector('.shape-gap')).length).toBe(2);
});

test('US-057-AC3: each block has an accessible name giving scene number, length, and storyline', async () => {
  await openOutline();
  const names = S.map((s) => `Scene ${s.number}, ${formatEighths(s.eighths)} pages, ${s.storyline ?? 'No storyline'}`);
  expect(names[0]).toBe('Scene 1, 1 pages, The bag'.replace('1 pages', `${formatEighths(S[0]!.eighths)} pages`));
  blocks().forEach((el, i) => {
    // The name is exposed: the block is a button or an image, and its label is the name.
    expect(el.tagName === 'BUTTON' || el.getAttribute('role') === 'img').toBe(true);
    expect(within(strip()).getByLabelText(names[i]!)).toBe(el);
  });
});

test('US-057-AC4: clicking a block scrolls to that scene\'s card', async () => {
  await openOutline();
  const scrolled: Element[] = [];
  const original = HTMLElement.prototype.scrollIntoView;
  HTMLElement.prototype.scrollIntoView = vi.fn(function (this: HTMLElement) {
    scrolled.push(this);
  });
  try {
    const s = S[4]!;
    const block = within(strip()).getByRole('button', { name: `Scene ${s.number}, ${formatEighths(s.eighths)} pages, ${s.storyline ?? 'No storyline'}` });
    await act(async () => fireEvent.click(block));
    expect(scrolled).toEqual([card(5)]);
    expect(document.activeElement).toBe(card(5));
  } finally {
    HTMLElement.prototype.scrollIntoView = original;
  }
});

test('US-057-AC6: neighbouring beats alternate between the plain strip and a band, and the band keeps every colour readable', async () => {
  await openOutline();
  const g = groups();
  expect(g.length).toBeGreaterThan(3);
  g.forEach((group, i) => expect(group.classList.contains('shape-band')).toBe(i % 2 === 1));
  // The band is the workspace colour in both themes, as the stylesheet applies it.
  const { readFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const css = readFileSync(join(__dirname, '../../../src/features/storyshape/storyshape.css'), 'utf8');
  expect(css).toMatch(/\.shape-band\s*\{[^}]*background:\s*var\(--bg\)/);
  const design = readFileSync(join(__dirname, '../../../DESIGN.md'), 'utf8');
  const token = (name: string) => [...design.matchAll(new RegExp(`^\\| \`--${name}\` \\| \`(#[0-9A-Fa-f]{6})\` \\| \`(#[0-9A-Fa-f]{6})\` \\|`, 'gm'))][0]!;
  const lum = (hex: string) => {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
  };
  const contrast = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const { STORYLINE_COLOURS } = await import('../../../src/features/storylines/colours');
  (['light', 'dark'] as const).forEach((theme, t) => {
    const band = token('bg')[t + 1]!;
    expect(contrast(token('muted')[t + 1]!, band)).toBeGreaterThanOrEqual(4.5);
    STORYLINE_COLOURS[theme].forEach((c) => expect(contrast(c.fill, band)).toBeGreaterThanOrEqual(3));
  });
});
