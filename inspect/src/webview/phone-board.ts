import { ItemKind } from '../../../packages/boards/src/model';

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
  [ItemKind.Component]: { name: 'component', edit: Edit.None }
};

export const PHONE_FIT_INSETS = { top: 24, right: 24, bottom: 124, left: 24 };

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
