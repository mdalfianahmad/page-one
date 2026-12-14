// The card's Move menu: the keyboard way to do everything a drag does (US-055-AC3).
// Move up, Move down, and Move to beat (the end of that beat's scenes, as a drop on its row).
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import type { BlockId } from '../../core/model';
import type { OutlineRow } from '../outline/store';
import type { MoveActions } from './actions';
import { stepTarget } from './ops';

export interface MoveMenuProps {
  sceneId: BlockId;
  number: number;
  rows: OutlineRow[];
  moves: MoveActions;
  /** US-113-AC2: a fixed scene's Move button is disabled. */
  fixed?: boolean;
}

export function MoveMenu({ sceneId, number, rows, moves, fixed = false }: MoveMenuProps) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const label = `Move scene ${number}`;
  const here = rows.find((r) => r.scenes.some((s) => s.id === sceneId))?.beat?.id ?? null;
  const beats = rows.filter((r) => r.beat && r.beat.id !== here).map((r) => r.beat!);
  const up = stepTarget(rows, sceneId, -1);
  const down = stepTarget(rows, sceneId, 1);

  useEffect(() => {
    if (open) menu.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')?.focus();
  }, [open]);

  const close = (focusButton: boolean) => {
    setOpen(false);
    if (focusButton) button.current?.focus();
  };
  // Picking an item, mouse or keyboard, returns focus to the moved card's Move button, so focus never
  // falls to the page when the menu goes. A card moved to another beat is a new element: render the
  // move now, then find the card by its scene.
  const pick = (f: () => void) => {
    flushSync(() => {
      setOpen(false);
      f();
    });
    const moved = document.querySelector<HTMLButtonElement>(`[data-drag-scene="${CSS.escape(sceneId)}"] .move-button`);
    (moved ?? button.current)?.focus();
  };
  // A press in the menu, or on its button, leaves focus where it is. macOS WebKit never focuses a
  // button on a mouse press: it takes focus off the menu item instead, and the menu, closing on that
  // blur, was gone before the click could reach the item. Because the press never moves focus, a click
  // that closes the menu puts focus back on the button itself (the open menu had it).
  const keepFocus = (e: MouseEvent) => e.preventDefault();
  const onKey = (e: KeyboardEvent) => {
    const items = [...(menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [])];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape') close(true);
    else if (e.key === 'ArrowDown') items[(i + 1) % items.length]?.focus();
    else if (e.key === 'ArrowUp') items[(i - 1 + items.length) % items.length]?.focus();
    else if (e.key === 'Home') items[0]?.focus();
    else if (e.key === 'End') items[items.length - 1]?.focus();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div className="move-menu">
      <button
        ref={button}
        type="button"
        className="move-button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open && !fixed}
        disabled={fixed}
        title={fixed ? 'Fixed in place' : undefined}
        onMouseDown={keepFocus}
        onClick={() => (open ? close(true) : setOpen(true))}
      >
        Move
      </button>
      {open && !fixed && (
        <div
          ref={menu}
          className="move-list"
          role="menu"
          aria-label={label}
          onKeyDown={onKey}
          onMouseDown={keepFocus}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null) && e.relatedTarget !== button.current) setOpen(false);
          }}
        >
          <button type="button" role="menuitem" disabled={!up} onClick={() => pick(() => moves.step(sceneId, -1))}>
            Move up
          </button>
          <button type="button" role="menuitem" disabled={!down} onClick={() => pick(() => moves.step(sceneId, 1))}>
            Move down
          </button>
          {beats.length > 0 && (
            <div role="group" aria-label="Move to beat" className="move-beats">
              <div className="move-group-label" aria-hidden="true">
                Move to beat
              </div>
              {beats.map((b) => (
                <button key={b.id} type="button" role="menuitem" onClick={() => pick(() => moves.moveScene(sceneId, { endOf: b.id }))}>
                  {`Beat ${b.number}: ${b.title}`}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
