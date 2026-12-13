// US-050-AC6: beat descriptions and scene summaries grow to fit their text. A field's height follows
// its text when it mounts, when the writer types, and when its width changes (a window resize rewraps
// the text). One shared observer watches every field; it acts only on a change of width, so setting
// the height never feeds back into it.

/** Sets the text area's height to its content's height, borders included. */
export function fitHeight(el: HTMLTextAreaElement): void {
  el.style.height = 'auto';
  const borders = el.offsetHeight - el.clientHeight;
  el.style.height = `${el.scrollHeight + borders}px`;
}

const widths = new WeakMap<Element, number>();
let observer: ResizeObserver | null = null;

/** Refits `el` whenever its width changes; returns the function that stops watching it. */
export function watchWidth(el: HTMLTextAreaElement): () => void {
  if (typeof ResizeObserver === 'undefined') return () => {};
  observer ??= new ResizeObserver((entries) => {
    for (const e of entries) {
      const w = e.contentRect.width;
      if (widths.get(e.target) === w) continue;
      widths.set(e.target, w);
      fitHeight(e.target as HTMLTextAreaElement);
    }
  });
  widths.set(el, el.getBoundingClientRect().width);
  observer.observe(el);
  return () => {
    observer?.unobserve(el);
    widths.delete(el);
  };
}
