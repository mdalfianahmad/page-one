import { expect, test, type Page } from '@playwright/test';
import { openScreen, SCREENS, SIZES } from '../layout/audit';
import { activeName, fromStart } from './support';

// US-092-AC2 on the production build with fake drivers: real Tab presses, real computed styles.

/**
 * In the page: how the focused element shows focus. A ring is an outline or box-shadow at least 2px
 * wide whose colour has at least 3:1 contrast with the surface behind the element; the script editor
 * (a text field) shows a blinking caret instead.
 */
const indicator = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return 'nothing focused';
    const rgb = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
    const lum = ([r, g, b]: number[]) => {
      const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(r!) + 0.7152 * f(g!) + 0.0722 * f(b!);
    };
    const contrast = (a: string, b: string) => {
      const [x, y] = [lum(rgb(a)), lum(rgb(b))].sort((p, q) => q - p);
      return (x! + 0.05) / (y! + 0.05);
    };
    const surface = (from: Element | null) => {
      for (let a = from; a; a = a.parentElement) {
        const c = getComputedStyle(a).backgroundColor;
        const v = rgb(c);
        if (v.length >= 3 && (v.length < 4 || v[3]! > 0.5)) return c;
      }
      return getComputedStyle(document.body).backgroundColor;
    };
    const cs = getComputedStyle(el);
    if (el.isContentEditable) {
      return cs.caretColor !== 'transparent' && contrast(cs.caretColor === 'auto' ? cs.color : cs.caretColor, surface(el)) >= 3
        ? 'ok'
        : `caret ${cs.caretColor} not visible`;
    }
    const behind = surface(el.parentElement);
    if (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2) {
      const ratio = contrast(cs.outlineColor, behind);
      return ratio >= 3 ? 'ok' : `outline ${cs.outlineColor} on ${behind} is ${ratio.toFixed(2)}:1`;
    }
    if (cs.boxShadow !== 'none') {
      const m = cs.boxShadow.match(/rgba?\([^)]*\)/);
      const spread = (cs.boxShadow.match(/(-?[\d.]+)px/g) ?? []).map(parseFloat);
      if (m && Math.max(...spread) >= 2 && contrast(m[0], behind) >= 3) return 'ok';
    }
    return `no focus ring (outline ${cs.outlineStyle} ${cs.outlineWidth}, shadow ${cs.boxShadow})`;
  });

/** Tabs through the whole screen (forward to the end or the editor, then backward), checking each stop. */
async function tabAndCheck(page: Page, key: 'Tab' | 'Shift+Tab'): Promise<string[]> {
  const bad: string[] = [];
  await fromStart(page);
  const seen = new Set<string>();
  let last: string | null = null;
  for (let n = 0; n < 300; n++) {
    await page.keyboard.press(key);
    const now = await activeName(page);
    if (now === null) continue;
    const how = await indicator(page);
    if (how !== 'ok') bad.push(`${now}: ${how}`);
    if (now === last) {
      await page.keyboard.press('ControlOrMeta+z');
      break;
    }
    if (seen.has(now)) break;
    seen.add(now);
    last = now;
  }
  return bad;
}

for (const theme of ['light', 'dark'] as const) {
  for (const screen of SCREENS) {
    test(`US-092-AC2: on ${screen} (${theme}) focus is visible on every control Tab reaches`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await page.setViewportSize({ width: SIZES[0].width, height: SIZES[0].height });
      await openScreen(page, screen);
      await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
      const bad = [...(await tabAndCheck(page, 'Tab')), ...(await tabAndCheck(page, 'Shift+Tab'))];
      expect(bad).toEqual([]);
    });
  }
}

test('US-092-AC2: focus is visible on open menu items', async ({ page }) => {
  await openScreen(page, 'Script');
  const bad: string[] = [];
  for (const menu of ['File', 'Edit', 'View', 'Help']) {
    await page.getByRole('navigation', { name: 'Menus' }).getByRole('button', { name: menu }).focus();
    await page.keyboard.press('Enter');
    const n = await page.locator('.menu-list .menu-item:enabled').count();
    for (let i = 0; i < n; i++) {
      await page.keyboard.press('Tab');
      const how = await indicator(page);
      if (how !== 'ok') bad.push(`${menu} item ${i}: ${how}`);
    }
    await page.keyboard.press('Escape');
    await page.getByRole('navigation', { name: 'Menus' }).getByRole('button', { name: menu }).click();
  }
  expect(bad).toEqual([]);
});

test('US-092-AC2: the check itself reports a control whose focus ring was removed', async ({ page }) => {
  await openScreen(page, 'Title Page');
  await page.addStyleTag({ content: '.switcher button:focus-visible { outline: none !important; box-shadow: none !important; }' });
  const bad = await tabAndCheck(page, 'Tab');
  expect(bad.length).toBeGreaterThanOrEqual(3);
  expect(bad.every((b) => b.includes('no focus ring'))).toBe(true);
});
