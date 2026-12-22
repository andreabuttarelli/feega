import { ALL_SIZES } from '@feega/live-edit/breakpoints';
import { headingOfFrameSource } from '../../../packages/boards/src/frame';
import { BOARDS_DIR, ItemKind, type Board, type Item } from '../../../packages/boards/src/model';
import { pageUrlOf } from './app-address';
import { viewUrlOf } from './board-view';
import type { Placed } from './canvas-live';

const MOUNT_ROUTE = '/__feega/mount';

export const frameFileOf = (board: string, item: Item): string => `${BOARDS_DIR}/${board}/${item.source}`;

const mountUrlOf = (base: string | null, board: string, item: Item, extra: Record<string, string>): string | null => (base ? pageUrlOf(`${MOUNT_ROUTE}?${new URLSearchParams({ file: frameFileOf(board, item), name: '', bare: '1', ...extra })}`, base) : null);

export const frameUrlOf = (base: string | null, board: string, item: Item): string | null => mountUrlOf(base, board, item, { live: '1' });

export const frameShotUrlOf = (base: string | null, board: string, item: Item): string | null => mountUrlOf(base, board, item, {});

const TILED = new Set([ItemKind.Frame, ItemKind.View]);

export type Tile =Placed & { item: Item };

export const tilesOf = (items: Item[], board: string, base: string | null, hidden: string[]): Tile[] =>
  items
    .filter((item) => TILED.has(item.kind) && !hidden.includes(item.id))
    .map((item) => ({ key: item.id, target: item.kind === ItemKind.View ? viewUrlOf(base, item) : frameUrlOf(base, board, item), x: item.x, y: item.y, width: item.w, height: item.h, item }));

export const insideTarget = (inside: string | null, outside: string | undefined): string | undefined => (inside === null ? outside : ALL_SIZES);

export const frameNameOf = (item: Item): string => item.name || headingOfFrameSource(item.content) || `Frame ${item.w}×${item.h}`;

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? '' : 's'}`;

const KIND_NOUN: Partial<Record<ItemKind, string>> = { [ItemKind.Frame]: 'frame', [ItemKind.View]: 'app view' };

const nounOf = (item: Item): string => KIND_NOUN[item.kind] ?? 'other item';

export function boardSummaryOf(board: Board): string {
  const counts = new Map<string, number>();
  board.items.forEach((item) => counts.set(nounOf(item), (counts.get(nounOf(item)) ?? 0) + 1));
  const parts = [...counts].map(([noun, count]) => plural(count, noun));

  return `${board.title} · ${parts.length ? parts.join(', ') : 'empty'}`;
}
