import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { read } from '../../../src/core/fountain';
import { open } from '../editor/support';

// Window sizes named in the PRD (Shared contracts).
export const SIZES = [
  { name: 'smallest', width: 1024, height: 640 },
  { name: 'common', width: 1440, height: 900 },
  { name: 'largest', width: 2560, height: 1440 },
] as const;

export const SCREENS = ['Script', 'Outline', 'Title Page'] as const;
export type Screen = (typeof SCREENS)[number];

const late = read(readFileSync(new URL('../../../fixtures/late-shift.fountain', import.meta.url), 'utf8'));

/** Launches, opens a new script, loads the late-shift fixture (title page, beats, scenes), shows `screen`. */
export async function openScreen(page: Page, screen: Screen): Promise<void> {
  await open(page);
  await page.evaluate((d) => window.__pageOneEditor!.load(d as never), late as unknown);
  await page.getByRole('group', { name: 'View' }).getByRole('button', { name: screen, exact: true }).click();
  if (screen === 'Outline') await expect(page.locator('.outline-row[data-beat]')).toHaveCount(7);
  if (screen === 'Title Page') {
    const form = page.getByRole('form', { name: 'Title page details' });
    await expect(form.locator('input, textarea')).toHaveCount(6);
    await expect(form.locator(':disabled')).toHaveCount(0);
  }
  if (screen === 'Script') await expect(page.locator('.script-editor > p').first()).toBeVisible();
}

export interface Finding {
  kind: 'unreachable' | 'cut-off' | 'overlap';
  what: string;
}

/** Selector for every interactive control. */
export const CONTROLS =
  'button, input, textarea, select, a[href], [role="button"], [role="menuitem"], [contenteditable="true"], [tabindex]:not([tabindex="-1"])';

/**
 * In the page: every visible control can be scrolled into the window and is the topmost element at
 * its centre; no visible text is clipped by an ancestor that hides overflow; no two pieces of text in
 * different elements overlap. Returns what failed.
 */
export function layoutAudit(page: Page): Promise<Finding[]> {
  return page.evaluate((controlsSel) => {
    const out: { kind: 'unreachable' | 'cut-off' | 'overlap'; what: string }[] = [];
    const describe = (el: Element) => {
      const label = el.getAttribute('aria-label') ?? (el.textContent ?? '').trim().slice(0, 30);
      return `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.split(' ').join('.') : ''} "${label}"`;
    };
    const shown = (el: Element) => {
      const cs = getComputedStyle(el);
      return el.getClientRects().length > 0 && cs.visibility !== 'hidden' && cs.display !== 'none';
    };
    // Screen-reader-only text (clipped to 1px on purpose) is not visible text.
    const srOnly = (el: Element) => {
      for (let a: Element | null = el; a; a = a.parentElement) {
        const r = a.getBoundingClientRect();
        if (getComputedStyle(a).position === 'absolute' && r.width <= 1 && r.height <= 1) return true;
      }
      return false;
    };
    // Notices float above everything by design; none are raised in these tests.
    const skip = (el: Element) => el.closest('.notice-region, [aria-hidden="true"]') !== null;

    // 1. Reachable.
    for (const el of Array.from(document.querySelectorAll(controlsSel))) {
      if (!shown(el) || skip(el)) continue;
      // A control inside the script text (the page itself) is the editor; the editor root is checked.
      if (el.parentElement?.closest('[contenteditable="true"]')) continue;
      el.scrollIntoView({ block: 'center', inline: 'center' });
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) {
        out.push({ kind: 'unreachable', what: `${describe(el)} has no size` });
        continue;
      }
      // The centre of the part of the control inside the window.
      const left = Math.max(r.left, 0), right = Math.min(r.right, innerWidth);
      const topY = Math.max(r.top, 0), bottom = Math.min(r.bottom, innerHeight);
      const inView = right - left >= 1 && bottom - topY >= 1;
      const cx = Math.min((left + right) / 2, innerWidth - 1);
      const cy = Math.min((topY + bottom) / 2, innerHeight - 1);
      const top = document.elementFromPoint(cx, cy);
      const hit = !!top && (top === el || el.contains(top) || (top.contains(el) && top.tagName === 'LABEL'));
      if (!inView || !hit) {
        out.push({ kind: 'unreachable', what: `${describe(el)} at ${Math.round(r.left)},${Math.round(r.top)} covered by ${top ? describe(top) : 'nothing'}` });
      }
    }
    window.scrollTo(0, 0);
    for (const s of Array.from(document.querySelectorAll('*'))) {
      if (s.scrollTop) s.scrollTop = 0;
      if (s.scrollLeft) s.scrollLeft = 0;
    }

    // 2. Text boxes.
    type Box = { el: Element; r: DOMRect; text: string };
    const boxes: Box[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = (n.textContent ?? '').trim();
      const el = n.parentElement;
      if (!text || !el || !shown(el) || skip(el) || srOnly(el)) continue;
      if (el.closest('script, style, option')) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      // Only the part of the text inside every scrolling or clipping ancestor is on screen; text scrolled
      // out of a scroll container is not drawn, so it cannot overlap anything.
      for (const raw of Array.from(range.getClientRects())) {
        let l = raw.left, t = raw.top, rr = raw.right, bb = raw.bottom;
        for (let a: Element | null = el; a && a !== document.body; a = a.parentElement) {
          const cs = getComputedStyle(a);
          if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
          const ar = a.getBoundingClientRect();
          if (cs.overflowX !== 'visible') { l = Math.max(l, ar.left); rr = Math.min(rr, ar.right); }
          if (cs.overflowY !== 'visible') { t = Math.max(t, ar.top); bb = Math.min(bb, ar.bottom); }
        }
        if (rr - l > 0.5 && bb - t > 0.5) boxes.push({ el, r: new DOMRect(l, t, rr - l, bb - t), text });
      }
      // Clipped by an ancestor that hides overflow (scroll containers are reachable, so not clipped).
      const all = range.getBoundingClientRect();
      for (let a: Element | null = el; a && a !== document.body; a = a.parentElement) {
        const cs = getComputedStyle(a);
        const clipX = cs.overflowX === 'hidden' || cs.overflowX === 'clip';
        const clipY = cs.overflowY === 'hidden' || cs.overflowY === 'clip';
        if (!clipX && !clipY) continue;
        const ar = a.getBoundingClientRect();
        const cut =
          (clipX && (all.left < ar.left - 1 || all.right > ar.right + 1)) ||
          (clipY && (all.top < ar.top - 1 || all.bottom > ar.bottom + 1));
        if (cut) {
          out.push({ kind: 'cut-off', what: `"${text.slice(0, 30)}" in ${describe(el)} clipped by ${describe(a)}` });
          break;
        }
      }
      if (getComputedStyle(el).textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1) {
        out.push({ kind: 'cut-off', what: `"${text.slice(0, 30)}" in ${describe(el)} ends in an ellipsis` });
      }
    }
    // Text outside the window with no way to scroll to it is cut off too.
    const docW = document.documentElement.scrollWidth;
    if (docW > innerWidth + 1) out.push({ kind: 'cut-off', what: `page scrolls sideways (${docW} > ${innerWidth})` });

    // 3. Overlap between text of different elements (an element and its own descendants may nest).
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]!;
        const b = boxes[j]!;
        if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue;
        const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (w > 2 && h > 2) out.push({ kind: 'overlap', what: `"${a.text.slice(0, 25)}" overlaps "${b.text.slice(0, 25)}"` });
      }
    }
    return out;
  }, CONTROLS);
}
