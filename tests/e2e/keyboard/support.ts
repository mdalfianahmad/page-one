import type { Page } from '@playwright/test';
import { CONTROLS } from '../layout/audit';

export interface Walk {
  /** Every visible, enabled control, named. */
  controls: string[];
  /** The controls focus reached, in order. */
  reached: string[];
  /** A control Tab could not move past (focus stayed on it), if any. */
  stuck: string | null;
}

/**
 * Names a control by its place in the document (a chain of child positions) plus its tag and label,
 * so a control rebuilt in place (the element bar is rebuilt on each editor update) keeps its name.
 */
function nameScript(sel: string) {
  return (el: Element | null): string | null => {
    const c = el?.closest(sel);
    if (!c) return null;
    const path: number[] = [];
    for (let a: Element = c; a.parentElement && a !== document.body; a = a.parentElement) {
      path.unshift(Array.prototype.indexOf.call(a.parentElement.children, a));
    }
    const label = c.getAttribute('aria-label') ?? (c.textContent ?? '').trim().slice(0, 24);
    return `${c.tagName.toLowerCase()} "${label}" @${path.join('.')}`;
  };
}

/** The visible, enabled controls (the test-only probe and notices aside). */
export function controls(page: Page): Promise<string[]> {
  return page.evaluate(
    ([sel, nameSrc]) => {
      const name = new Function(`return (${nameSrc})`)()(sel) as (el: Element) => string;
      return Array.from(document.querySelectorAll<HTMLElement>(sel))
        .filter((el) => {
          const cs = getComputedStyle(el);
          if (el.getClientRects().length === 0 || cs.visibility === 'hidden' || cs.display === 'none') return false;
          if ((el as HTMLButtonElement).disabled) return false;
          if (el.closest('[inert], .notice-region, [data-testid="probe-editor"]')) return false;
          return !el.parentElement?.closest('[contenteditable="true"]');
        })
        .map(name);
    },
    [CONTROLS, nameScript.toString()] as const,
  );
}

export const activeName = (page: Page): Promise<string | null> =>
  page.evaluate(
    ([sel, nameSrc]) => (new Function(`return (${nameSrc})`)()(sel) as (el: Element | null) => string | null)(document.activeElement),
    [CONTROLS, nameScript.toString()] as const,
  );

/** Puts the sequential focus starting point at the very start of the document, with nothing focused. */
export async function fromStart(page: Page): Promise<void> {
  await page.evaluate(() => {
    const s = document.createElement('span');
    s.tabIndex = -1;
    document.body.prepend(s);
    s.focus();
    s.blur();
    s.remove();
  });
}

/** Presses `key` from the start of the document until focus comes back round or stops moving. */
export async function walk(page: Page, key: 'Tab' | 'Shift+Tab', limit = 300): Promise<Omit<Walk, 'controls'>> {
  await fromStart(page);
  const reached: string[] = [];
  let last: string | null = null;
  for (let n = 0; n < limit; n++) {
    await page.keyboard.press(key);
    const now = await activeName(page);
    if (now !== null && now === last) {
      // Focus stayed put: Tab is a writing key there (the script editor changes the element type).
      // Undo that one change so the walk leaves the script as it found it.
      await page.keyboard.press('ControlOrMeta+z');
      return { reached, stuck: now };
    }
    if (now !== null && reached.includes(now)) break;
    if (now !== null) reached.push(now);
    last = now;
  }
  return { reached, stuck: null };
}
