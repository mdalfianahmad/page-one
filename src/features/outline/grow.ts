// US-050-AC6: beat descriptions and scene summaries grow to fit their text. A field's height follows
// its text when it mounts, when the writer types or the value is reset (Escape, a refused edit), when
// its width changes (a window resize rewraps the text), and when a font finishes loading (the text
// rewraps at the same width). One shared observer watches every field; it acts only on a change of
// width, so setting the height never feeds back into it.

const watched = new Set<HTMLTextAreaElement>();
const widths = new WeakMap<Element, number>();
let observer: ResizeObserver | null = null;
let fontsHooked = false;

/** Scroll positions of the scrolling ancestors of the fields, so collapsing a field to measure it never moves the view. */
function scrollers(els: Iterable<HTMLTextAreaElement>): Map<Element, number> {
  const out = new Map<Element, number>();
  for (const el of els)
    for (let a = el.parentElement; a; a = a.parentElement) if (!out.has(a) && a.scrollTop) out.set(a, a.scrollTop);
  return out;
}

/** Sets each text area's height to its content's height, borders included: all reads, then all writes. */
export function fitAll(els: Iterable<HTMLTextAreaElement>): void {
  const list = [...els].filter((el) => el.isConnected);
  if (list.length === 0) return;
  const keep = scrollers(list);
  for (const el of list) el.style.height = 'auto';
  const heights = list.map((el) => el.scrollHeight + el.offsetHeight - el.clientHeight);
  list.forEach((el, i) => (el.style.height = `${heights[i]}px`));
  keep.forEach((top, a) => (a.scrollTop = top));
}

/** Sets the text area's height to its content's height. */
export const fitHeight = (el: HTMLTextAreaElement): void => fitAll([el]);

let pending: Set<HTMLTextAreaElement> | null = null;
/** Fits `el` with every other field scheduled in the same task, before the browser paints. */
export function scheduleFit(el: HTMLTextAreaElement): void {
  if (!pending) {
    pending = new Set();
    queueMicrotask(() => {
      const batch = pending!;
      pending = null;
      fitAll(batch);
    });
  }
  pending.add(el);
}

/** Refits `el` whenever its width changes or a font loads; returns the function that stops watching it. */
export function watchWidth(el: HTMLTextAreaElement): () => void {
  watched.add(el);
  if (!fontsHooked && typeof document !== 'undefined' && document.fonts) {
    fontsHooked = true;
    document.fonts.addEventListener('loadingdone', () => fitAll(watched));
  }
  if (typeof ResizeObserver !== 'undefined') {
    observer ??= new ResizeObserver((entries) => {
      const changed: HTMLTextAreaElement[] = [];
      for (const e of entries) {
        const w = e.contentRect.width;
        const before = widths.get(e.target);
        widths.set(e.target, w);
        // The first report only records the width: the field was fitted when it mounted.
        if (before !== undefined && before !== w) changed.push(e.target as HTMLTextAreaElement);
      }
      fitAll(changed);
    });
    observer.observe(el);
  }
  return () => {
    watched.delete(el);
    observer?.unobserve(el);
    widths.delete(el);
  };
}
