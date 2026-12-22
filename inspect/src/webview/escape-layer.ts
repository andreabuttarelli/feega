const OPEN_LAYER = '[data-popover-content], [role=menu], [role=alertdialog][aria-modal=true]';
const ESCAPE_KEY = 'Escape';

const heldByLayer = new WeakSet<KeyboardEvent>();

export function noteEscape(e: KeyboardEvent, root: ParentNode = document) {
  if (e.key === ESCAPE_KEY && root.querySelector(OPEN_LAYER) !== null) {
    heldByLayer.add(e);
  }
}

export const escapeHeldByLayer = (e: KeyboardEvent) => heldByLayer.has(e);
