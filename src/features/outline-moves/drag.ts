// Drag and drop of scene cards. A card dropped on a card goes in front of it; dropped on a beat row's
// card area (not on a card) it goes to the end of that beat's scenes.
import type { DragEvent } from 'react';
import type { BlockId } from '../../core/model';
import type { MoveTarget } from './ops';

const TYPE = 'application/x-page-one-scene';
let dragging: BlockId | null = null;

const draggedId = (e: DragEvent): BlockId | null => e.dataTransfer?.getData(TYPE) || dragging;

export function cardDrag(sceneId: BlockId, move: (id: BlockId, target: MoveTarget) => void) {
  return {
    draggable: true,
    onDragStart(e: DragEvent) {
      dragging = sceneId;
      e.dataTransfer?.setData(TYPE, sceneId);
      if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
    },
    onDragEnd() {
      dragging = null;
    },
    onDragOver(e: DragEvent) {
      if (draggedId(e)) e.preventDefault();
    },
    onDrop(e: DragEvent) {
      const id = draggedId(e);
      if (!id) return;
      e.preventDefault();
      e.stopPropagation();
      dragging = null;
      if (id !== sceneId) move(id, { before: sceneId });
    },
  };
}

export function rowDrop(beatId: BlockId | null, move: (id: BlockId, target: MoveTarget) => void) {
  return {
    onDragOver(e: DragEvent) {
      if (draggedId(e)) e.preventDefault();
    },
    onDrop(e: DragEvent) {
      const id = draggedId(e);
      if (!id) return;
      e.preventDefault();
      dragging = null;
      move(id, { endOf: beatId });
    },
  };
}
