// Dragging scene cards, with pointer events. A card dropped on a card goes in front of it; dropped
// anywhere else on a beat's row it goes to the end of that beat's scenes.
//
// Not HTML drag and drop: in the desktop app the window's own drag-and-drop handler (which opens a
// .fountain file dropped on the window, US-011-AC1) takes every drag over the webview, so dragover and
// drop never reach the page on macOS (wry's WKWebView handler never passes them on) nor on Windows.
// Pointer events are not drags to the operating system, so the shell never sees them.
//
// A drag ends with a drop only on the release of the same pointer after the drag distance. Anything
// that can lose that release cancels it without a move: the window losing focus, the page hidden,
// pointercancel, losing pointer capture, Escape, a move with no button held, or a new press.
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { BlockId } from '../../core/model';
import type { MoveTarget } from './ops';

type Move = (id: BlockId, target: MoveTarget) => void;

/** How far (CSS pixels) the pointer travels before a press on a card becomes a drag, so a click stays a click. */
const DRAG_DISTANCE = 4;
/** Within this distance of the Outline's top or bottom edge a drag scrolls it. */
const EDGE = 48;
/** A press on one of these is the control's, never a drag. */
const CONTROLS = 'input, textarea, select, button, a[href], label, [contenteditable="true"], [role="menu"]';

interface Drag {
  sceneId: BlockId;
  card: HTMLElement;
  move: Move;
  pointerId: number;
  x: number;
  y: number;
  started: boolean;
  over: HTMLElement | null;
}

let drag: Drag | null = null;

/** The drop under the pointer: in front of a card, or the end of a row's beat (null beat: Unassigned). */
function dropAt(el: EventTarget | null, sceneId: BlockId): { el: HTMLElement; target: MoveTarget } | null {
  if (!(el instanceof Element)) return null;
  const card = el.closest<HTMLElement>('[data-drag-scene]');
  if (card) {
    const id = card.dataset.dragScene!;
    return id === sceneId ? null : { el: card, target: { before: id } };
  }
  const row = el.closest<HTMLElement>('[data-drop-beat]');
  return row ? { el: row, target: { endOf: row.dataset.dropBeat || null } } : null;
}

function mark(el: HTMLElement | null) {
  if (!drag || drag.over === el) return;
  drag.over?.removeAttribute('data-drop-target');
  el?.setAttribute('data-drop-target', '');
  drag.over = el;
}

function scrollNear(y: number) {
  const box = drag?.card.closest<HTMLElement>('.outline-scroll');
  if (!box) return;
  const r = box.getBoundingClientRect();
  if (y < r.top + EDGE) box.scrollTop -= r.top + EDGE - y;
  else if (y > r.bottom - EDGE) box.scrollTop += y - (r.bottom - EDGE);
}

/** The element under the pointer. While the card holds pointer capture, events target the card, so ask the document. */
function under(e: PointerEvent): EventTarget | null {
  return (typeof document.elementFromPoint === 'function' && document.elementFromPoint(e.clientX, e.clientY)) || e.target;
}

function onMove(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.pointerId) return;
  // No button held: the release happened where the page never saw it (another app, outside the window).
  if (e.buttons === 0) return end();
  if (!drag.started) {
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < DRAG_DISTANCE) return;
    drag.started = true;
    drag.card.setAttribute('data-dragging', '');
    document.documentElement.setAttribute('data-scene-drag', '');
    window.getSelection()?.removeAllRanges();
    try {
      drag.card.setPointerCapture?.(drag.pointerId);
    } catch {
      // The pointer is already gone (NotFoundError): the window listeners still see it, or the guards end it.
    }
  }
  e.preventDefault();
  mark(dropAt(under(e), drag.sceneId)?.el ?? null);
  scrollNear(e.clientY);
}

function onUp(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.pointerId) return;
  const d = drag;
  end();
  if (!d.started) return;
  const drop = dropAt(under(e), d.sceneId);
  if (drop) d.move(d.sceneId, drop.target);
}

/** A new press while a drag is live means its release was lost: drop nothing, start nothing from it. */
function onDown() {
  end();
}

function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || !drag) return;
  if (drag.started) {
    e.preventDefault();
    e.stopPropagation();
  }
  end();
}

function onHidden() {
  if (document.visibilityState === 'hidden') end();
}

/** Ends the drag, if any, without a move. Every way a drag can be lost comes here. */
function end() {
  if (!drag) return;
  const { card, pointerId } = drag;
  mark(null);
  card.removeAttribute('data-dragging');
  document.documentElement.removeAttribute('data-scene-drag');
  window.removeEventListener('pointermove', onMove);
  window.removeEventListener('pointerup', onUp);
  window.removeEventListener('pointercancel', end);
  window.removeEventListener('pointerdown', onDown, true);
  window.removeEventListener('keydown', onKey, true);
  window.removeEventListener('blur', end);
  document.removeEventListener('visibilitychange', onHidden);
  card.removeEventListener('lostpointercapture', end);
  drag = null;
  try {
    if (card.hasPointerCapture?.(pointerId)) card.releasePointerCapture(pointerId);
  } catch {
    // Nothing to release.
  }
}

/**
 * Props for a scene card: pressing on it (not on one of its controls) and moving drags it. A fixed
 * scene (US-113-AC2) is still a place to drop another card, but pressing on it starts no drag.
 */
export function cardDrag(sceneId: BlockId, move: Move, fixed = false) {
  if (fixed) return { 'data-drag-scene': sceneId, 'data-fixed': '' };
  return {
    'data-drag-scene': sceneId,
    onPointerDown(e: ReactPointerEvent<HTMLElement>) {
      if (e.button !== 0 || !e.isPrimary || (e.target instanceof Element && e.target.closest(CONTROLS))) return;
      end();
      const card = e.currentTarget;
      drag = { sceneId, card, move, pointerId: e.pointerId, x: e.clientX, y: e.clientY, started: false, over: null };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', end);
      // Capture phase, added during this press's own dispatch: it hears only later presses.
      window.addEventListener('pointerdown', onDown, true);
      window.addEventListener('keydown', onKey, true);
      window.addEventListener('blur', end);
      document.addEventListener('visibilitychange', onHidden);
      card.addEventListener('lostpointercapture', end);
    },
  };
}

/** Props for a beat's row (null: the Unassigned row): a card dropped on it goes to the end of its scenes. */
export function rowDrop(beatId: BlockId | null) {
  return { 'data-drop-beat': beatId ?? '' };
}
