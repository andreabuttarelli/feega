import { ALL_SIZES } from '@feega/live-edit/breakpoints';
import { BOARDS_DIR, ItemKind, type Item } from '../../../packages/boards/src/model';
import { pageUrlOf } from './app-address';
import type { Placed } from './canvas-live';

const MOUNT_ROUTE = '/__feega/mount';

export const frameFileOf = (board: string, item: Item): string => `${BOARDS_DIR}/${board}/${item.source}`;

export const frameUrlOf = (base: string | null, board: string, item: Item): string | null => (base ? pageUrlOf(`${MOUNT_ROUTE}?${new URLSearchParams({ file: frameFileOf(board, item), name: '', bare: '1', live: '1' })}`, base) : null);

export type Tile = Placed & { item: Item };

export const tilesOf = (items: Item[], board: string, base: string | null, hidden: string[]): Tile[] =>
  items
    .filter((item) => item.kind === ItemKind.Frame && !hidden.includes(item.id))
    .map((item) => ({ key: item.id, target: frameUrlOf(base, board, item), x: item.x, y: item.y, width: item.w, height: item.h, item }));

export const insideTarget = (inside: string | null, outside: string | undefined): string | undefined => (inside === null ? outside : ALL_SIZES);
