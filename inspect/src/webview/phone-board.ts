import { ItemKind } from '../../../packages/boards/src/model';
import type { Bounds } from './canvas-layout';
import { CANVAS_MAX_ZOOM, isWhole, type CanvasView, type Insets, type Viewport } from './canvas-view';

export enum Edit {
  Text = 'text',
  None = 'none'
}

export enum AddStep {
  Choose = 'choose',
  Link = 'link',
  Page = 'page'
}

export const ITEM_SHEET: Record<ItemKind, { name: string; edit: Edit }> = {
  [ItemKind.Text]: { name: 'note', edit: Edit.Text },
  [ItemKind.Image]: { name: 'picture', edit: Edit.None },
  [ItemKind.Link]: { name: 'link', edit: Edit.None },
  [ItemKind.Doc]: { name: 'doc', edit: Edit.Text },
  [ItemKind.Frame]: { name: 'frame', edit: Edit.None },
  [ItemKind.View]: { name: 'page', edit: Edit.None },
  [ItemKind.Component]: { name: 'component', edit: Edit.None },
  [ItemKind.Shape]: { name: 'shape', edit: Edit.None },
  [ItemKind.Connector]: { name: 'connector', edit: Edit.None }
};

export const PHONE_FIT_INSETS = { top: 24, right: 24, bottom: 124, left: 24 };

export const PHONE_ITEM_INSETS = { top: 24, right: 24, bottom: 330, left: 24 };

export const READABLE_SHARE = 0.6;

const REAL_SIZE = 1;

export function closeUp(view: CanvasView, viewport: Viewport, box: Bounds, insets: Insets): CanvasView {
  const room = { w: viewport.w - insets.left - insets.right, h: viewport.h - insets.top - insets.bottom };
  if (room.w <= 0 || room.h <= 0 || box.width <= 0 || box.height <= 0) {
    return view;
  }
  const fits = Math.min(room.w / box.width, room.h / box.height);
  const wanted = Math.max((READABLE_SHARE * viewport.w) / box.width, REAL_SIZE);
  const scale = Math.min(Math.max(view.scale, wanted), fits, CANVAS_MAX_ZOOM);
  if (scale === view.scale && isWhole(view, viewport, box, insets)) {
    return view;
  }

  return { scale, x: insets.left + (room.w - box.width * scale) / 2 - box.x * scale, y: insets.top + (room.h - box.height * scale) / 2 - box.y * scale };
}

const SCHEME = /^https?:\/\//i;

export function addressOf(typed: string): string | null {
  const text = typed.trim();
  const full = SCHEME.test(text) ? text : `https://${text}`;
  if (text === '' || /\s/.test(text)) {
    return null;
  }

  try {
    new URL(full);

    return full;
  } catch {
    return null;
  }
}

export const boardTitle = (list: { id: string; title: string }[], open: string | null): string => list.find((board) => board.id === open)?.title ?? 'boards';
