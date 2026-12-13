// Dragging scene cards, with pointer events. A card dropped on a card goes in front of it; dropped
// anywhere else on a beat's row it goes to the end of that beat's scenes.
//
// Not HTML drag and drop: in the desktop app the window's own drag-and-drop handler (which opens a
// .fountain file dropped on the window, US-011-AC1) takes every drag over the webview, so dragover and
// drop never reach the page on macOS (wry's WKWebView handler never passes them on) nor on Windows.
// Pointer events are not drags to the operating system, so the shell never sees them.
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

function onMove(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.pointerId) return;
  if (!drag.started) {
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < DRAG_DISTANCE) return;
    drag.started = true;
    drag.card.setAttribute('data-dragging', '');
    document.documentElement.setAttribute('data-scene-drag', '');
    window.getSelection()?.removeAllRanges();
  }
  e.preventDefault();
  mark(dropAt(e.target, drag.sceneId)?.el ?? null);
  scrollNear(e.clientY);
}

function onUp(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.pointerId) return;
  const d = drag;
  end();
  if (!d.started) return;
  const drop = dropAt(e.target, d.sceneId);
  if (drop) d.move(d.sceneId, drop.target);
}

function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || !drag?.started) return;
  e.preventDefault();
  e.stopPropagation();
  end();
}

function end() {
  if (!drag) return;
  mark(null);
  drag.card.removeAttribute('data-dragging');
  document.documentElement.removeAttribute('data-scene-drag');
  window.removeEventListener('pointermove', onMove);
  window.removeEventListener('pointerup', onUp);
  window.removeEventListener('pointercancel', end);
  window.removeEventListener('keydown', onKey, true);
  drag = null;
}

/** Props for a scene card: pressing on it (not on one of its controls) and moving drags it. */
export function cardDrag(sceneId: BlockId, move: Move) {
  return {
    'data-drag-scene': sceneId,
    onPointerDown(e: ReactPointerEvent<HTMLElement>) {
      if (e.button !== 0 || !e.isPrimary || (e.target instanceof Element && e.target.closest(CONTROLS))) return;
      end();
      drag = { sceneId, card: e.currentTarget, move, pointerId: e.pointerId, x: e.clientX, y: e.clientY, started: false, over: null };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', end);
      window.addEventListener('keydown', onKey, true);
    },
  };
}

/** Props for a beat's row (null: the Unassigned row): a card dropped on it goes to the end of its scenes. */
export function rowDrop(beatId: BlockId | null) {
  return { 'data-drop-beat': beatId ?? '' };
}
