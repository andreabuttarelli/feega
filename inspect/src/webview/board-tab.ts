import { ItemKind, type Board, type Item } from '../../../packages/boards/src/model';
import { VIEWS } from './board-kinds';
import type { MenuPage, MenuRow } from './page-menu';
import type { Entry, TabList } from './tab-bar';

export type BoardAt = { board: string; frame: string | null };

export enum Gone {
  Frame = 'frame',
  Board = 'board'
}

export const NEW_BOARD = 'new-board';
export const ALL_BOARDS = '/';

const BETWEEN = '/';
const FRAMES = new Set([ItemKind.Frame, ItemKind.Image, ItemKind.View, ItemKind.Component]);

export const frameKey = (board: string, frame: string): string => `${board}${BETWEEN}${frame}`;

export function boardAt(key: string | null): BoardAt | null {
  if (key === null) {
    return null;
  }
  const [board, frame] = key.split(BETWEEN);

  return { board, frame: frame ?? null };
}

export const isFrame = (item: Item): boolean => FRAMES.has(item.kind);

export const loneFrameOf = (list: Board[], board: string, frame: string): Item | null => list.find((one) => one.id === board)?.items.find((item) => item.id === frame && isFrame(item)) ?? null;

const nameOf = (item: Item): string => item.name || VIEWS[item.kind].name(item);

export function boardTitleOf(list: Board[], key: string | null): string | null {
  const at = boardAt(key);
  if (!at) {
    return null;
  }
  if (at.frame === null) {
    return list.find((one) => one.id === at.board)?.title ?? null;
  }
  const item = loneFrameOf(list, at.board, at.frame);

  return item && nameOf(item);
}

export function goneOf(list: Board[], { board, frame }: BoardAt): Gone | null {
  if (frame === null || loneFrameOf(list, board, frame)) {
    return null;
  }

  return list.some((one) => one.id === board) ? Gone.Frame : Gone.Board;
}

const framesOf = (board: Board): Entry[] => board.items.filter(isFrame).map((item) => ({ key: frameKey(board.id, item.id), label: nameOf(item) }));

export function boardEntries(list: Board[]): Entry[] | null {
  if (list.length === 0) {
    return null;
  }

  return [{ key: ALL_BOARDS, label: 'all boards' }, { key: NEW_BOARD, label: 'new board' }, ...list.flatMap((board) => [{ key: board.id, label: board.title }, ...framesOf(board)])];
}

export function boardMenu(entries: Entry[]): MenuRow[] {
  const rowOf = (entry: Entry, group: string | null): MenuPage => ({ entry, name: entry.label, group });

  return entries
    .filter((entry) => entry.key === ALL_BOARDS || boardAt(entry.key)?.frame === null)
    .map((entry) => {
      const frames = entries.filter((one) => one.key.startsWith(frameKey(entry.key, '')));

      return frames.length === 0 ? { id: entry.key, page: rowOf(entry, null) } : { id: entry.key, group: entry.label, own: rowOf(entry, null), pages: frames.map((one) => rowOf(one, entry.label)) };
    });
}

export function siblingFrames(list: Board[], { board }: BoardAt): TabList | null {
  const found = list.find((one) => one.id === board);

  return found ? { name: found.title, items: framesOf(found), typed: false, extra: { key: board, label: 'whole board' } } : null;
}
