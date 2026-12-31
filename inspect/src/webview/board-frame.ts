import { ALL_SIZES } from '@feega/live-edit/breakpoints';
import { parseComponent, type ComponentSpec } from '../../../packages/boards/src/component';
import type { Sides } from './board-area';
import { persistedSides, rowRevOf } from './board-component';
import { headingOfFrameSource } from '../../../packages/boards/src/frame';
import { BOARDS_DIR, ItemKind, type Board, type Item } from '../../../packages/boards/src/model';
import { pageUrlOf } from './app-address';
import { viewUrlOf, type VariantUrls } from './board-view';
import type { Placed } from './canvas-live';

const MOUNT_ROUTE = '/__feega/mount';

export const frameFileOf = (board: string, item: Item): string => `${BOARDS_DIR}/${board}/${item.source}`;

const FILE_EXTENSION = /\.[^./]+$/;

export function frameTitleOf(list: Board[], path: string): string | null {
  const id = path.startsWith(`${BOARDS_DIR}/`) ? path.slice(BOARDS_DIR.length + 1).split('/')[0] : null;
  const item = list.find((board) => board.id === id)?.items.find((one) => one.kind === ItemKind.Frame && frameFileOf(id!, one) === path);

  return item ? frameNameOf(item) : id && path.slice(path.lastIndexOf('/') + 1).replace(FILE_EXTENSION, '');
}

const mountUrlOf = (base: string | null, board: string, item: Item, extra: Record<string, string>): string | null => (base ? pageUrlOf(`${MOUNT_ROUTE}?${new URLSearchParams({ file: frameFileOf(board, item), name: '', bare: '1', ...extra })}`, base) : null);

const variantsParam = (spec: ComponentSpec): string => JSON.stringify(spec.variants.map(({ name, props }) => ({ name, props })));

const FIXED_PARAMS = { w: 'fixw', h: 'fixh' };

const fixedParams = (sides: Sides): Record<string, string> => ({ ...(sides.w && { [FIXED_PARAMS.w]: '1' }), ...(sides.h && { [FIXED_PARAMS.h]: '1' }) });

export const componentUrlOf = (base: string | null, spec: ComponentSpec, extra: Record<string, string>): string | null => (base ? pageUrlOf(`${MOUNT_ROUTE}?${new URLSearchParams({ file: spec.file, name: spec.export, fit: '1', row: '1', variants: variantsParam(spec), rev: rowRevOf(spec, persistedSides(spec)), ...(spec.width && { width: String(spec.width) }), ...fixedParams(persistedSides(spec)), ...extra })}`, base) : null);

export const probeUrlOf = (base: string | null, spec: ComponentSpec): string | null => {
  const { width: _width, area: _area, ...rest } = spec;

  return base ? pageUrlOf(`${MOUNT_ROUTE}?${new URLSearchParams({ file: spec.file, name: spec.export, fit: '1', row: '1', variants: variantsParam({ ...rest, variants: spec.variants.slice(0, 1) }), rev: 'probe', probe: '1', ...fixedParams({ w: true, h: true }) })}`, base) : null;
};

const firstTargets = new Map<string, string | null>();

const componentTargetOf = (base: string | null, board: string, item: Item): string | null => {
  const spec = parseComponent(item.content);
  const key = `${board}/${item.id}|${base}|${spec?.file}|${spec?.export}`;
  if (!spec) {
    return null;
  }
  if (!firstTargets.has(key)) {
    firstTargets.set(key, componentUrlOf(base, spec, { live: '1' }));
  }

  return firstTargets.get(key) ?? null;
};

export const frameUrlOf = (base: string | null, board: string, item: Item): string | null => (item.kind === ItemKind.Component ? componentTargetOf(base, board, item) : mountUrlOf(base, board, item, { live: '1' }));

export const frameShotUrlOf = (base: string | null, board: string, item: Item): string | null => {
  const spec = item.kind === ItemKind.Component ? parseComponent(item.content) : null;

  return spec ? componentUrlOf(base, spec, {}) : mountUrlOf(base, board, item, {});
};

const TILED = new Set([ItemKind.Frame, ItemKind.View, ItemKind.Component]);

export type Tile = Placed & { item: Item };

export const tilesOf = (items: Item[], board: string, base: string | null, hidden: string[], variants: VariantUrls = {}): Tile[] =>
  items
    .filter((item) => TILED.has(item.kind) && !hidden.includes(item.id))
    .map((item) => ({ key: item.id, target: item.kind === ItemKind.View ? viewUrlOf(base, item, variants) : frameUrlOf(base, board, item), x: item.x, y: item.y, width: item.w, height: item.h, item }));

type Box = { x: number; y: number; width: number; height: number };

export const insideTile = (rect: Box, tile: { width: number; height: number }): Box => {
  const x = Math.max(0, rect.x);
  const y = Math.max(0, rect.y);

  return { x, y, width: Math.max(0, Math.min(rect.x + rect.width, tile.width) - x), height: Math.max(0, Math.min(rect.y + rect.height, tile.height) - y) };
};

const WHOLE_ITEM_TEXT = new Set<ItemKind | null>([ItemKind.Frame, ItemKind.View]);

export const textDeviceOf = (inside: ItemKind | null, device: string | undefined): string | undefined => (WHOLE_ITEM_TEXT.has(inside) ? undefined : device);

export const insideTarget = (inside: ItemKind | null, outside: string | undefined): string | undefined => (inside === ItemKind.Frame ? ALL_SIZES : outside);

export const componentNameOf = (item: Item): string => item.name || parseComponent(item.content)?.export || parseComponent(item.content)?.file.split('/').pop()?.replace(/\.\w+$/, '') || 'Component';

export const frameNameOf = (item: Item): string => item.name || headingOfFrameSource(item.content) || `Frame ${item.w}×${item.h}`;

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? '' : 's'}`;

const KIND_NOUN: Partial<Record<ItemKind, string>> = { [ItemKind.Frame]: 'frame', [ItemKind.View]: 'app view', [ItemKind.Component]: 'component' };

const nounOf = (item: Item): string => KIND_NOUN[item.kind] ?? 'other item';

export function boardSummaryOf(board: Board): string {
  const counts = new Map<string, number>();
  board.items.forEach((item) => counts.set(nounOf(item), (counts.get(nounOf(item)) ?? 0) + 1));
  const parts = [...counts].map(([noun, count]) => plural(count, noun));

  return `${board.title} · ${parts.length ? parts.join(', ') : 'empty'}`;
}
