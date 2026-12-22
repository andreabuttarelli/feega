import type { Box, Item } from '../../../packages/boards/src/model';
import { serializeComponent, withArea, type Area, type AreaChange } from '../../../packages/boards/src/component';
import { areaOfItem, areaView } from './board-area-state.svelte';
import { firstArea, sidesOf, sizeAfterReport, type Extent, type Fill, type Sides } from './board-area';
import { pushedBelow } from './board-component';
import { pushRow, specOf } from './board-component.svelte';
import { probeFill } from './board-probe';
import { probeUrlOf } from './board-frame';
import { boardOf, checkpoint, place, writeContent } from './boards-state.svelte';
import type { MountStatus } from './canvas-card';
import type { Resize } from './board-drag';

type Ready = Extract<MountStatus, { kind: 'ready' }>;

const SIZE_EPSILON = 0.5;
const NO_SIDES: Sides = { w: false, h: false };

const itemOf = (boardId: string, id: string): Item | undefined => boardOf(boardId)?.items.find((one) => one.id === id);

const fills = new Map<string, Promise<Fill | null>>();
const measuring = new Set<string>();

function fillOf(base: string | null, item: Item): Promise<Fill | null> {
  const spec = specOf(item);
  const url = spec && probeUrlOf(base, spec);
  if (!spec || !url) {
    return Promise.resolve(null);
  }
  const key = `${base}|${spec.file}|${spec.export}|${JSON.stringify(spec.variants[0].props)}`;
  if (!fills.has(key)) {
    fills.set(key, probeFill(url).then((fill) => (fill === null && fills.delete(key), fill)));
  }

  return fills.get(key)!;
}

function adopt(boardId: string, id: string, area: Area) {
  const item = itemOf(boardId, id);
  const spec = specOf(item);
  if (!item || !spec) {
    return;
  }
  areaView.measured[id] = area;
  const now = areaOfItem(id, spec);
  Object.assign(item, { w: now.w ?? item.w, h: now.h ?? item.h });
  pushRow(item, spec);
}

function measure(boardId: string, item: Item, report: Ready, base: string | null) {
  const spec = specOf(item);
  const settled = spec?.area?.w && spec.area.h;
  if (!spec || !report.natural || settled || item.id in areaView.measured || measuring.has(item.id)) {
    return;
  }
  const natural: Extent = report.natural;
  measuring.add(item.id);
  void fillOf(base, item).then((fill) => {
    measuring.delete(item.id);
    fill && adopt(boardId, item.id, firstArea(natural, fill));
  });
}

const differs = (item: Item, next: { w: number; h: number }): boolean => Math.abs(item.w - next.w) > SIZE_EPSILON || Math.abs(item.h - next.h) > SIZE_EPSILON;

const unsavedSide = (spec: { area?: Area }, area: Area): boolean => (area.w !== undefined && spec.area?.w === undefined) || (area.h !== undefined && spec.area?.h === undefined);

export function heardSize(boardId: string, item: Item, report: Ready, base: string | null) {
  const spec = specOf(item);
  if (!spec || !report.size || areaView.dragging === item.id) {
    return;
  }
  measure(boardId, item, report, base);
  const area = areaOfItem(item.id, spec);
  const next = sizeAfterReport(area, report.size);
  if (!differs(item, next)) {
    return;
  }
  if (unsavedSide(spec, area)) {
    Object.assign(item, next);
    return;
  }
  const pushed = pushedBelow(boardOf(boardId)?.items ?? [], { id: item.id, x: item.x, y: item.y, w: next.w, h: next.h });
  place(boardId, [{ id: item.id, x: item.x, y: item.y, ...next }, ...pushed], false);
}

export function beginResize(item: Item, grip: Resize) {
  areaView.dragging = item.id;
  areaView.dragSides = sidesOf(grip);
  const spec = specOf(item);
  spec && pushRow(item, spec);
}

function release(key: string, change: AreaChange) {
  const sides = areaView.released[key] ?? NO_SIDES;
  areaView.released[key] = { w: change.w === undefined ? sides.w : change.w === null, h: change.h === undefined ? sides.h : change.h === null };
}

export function commitArea(boardId: string, key: string, change: AreaChange, box: Box | null, record: boolean) {
  const item = itemOf(boardId, key);
  const spec = specOf(item);
  if (!item || !spec) {
    return;
  }
  record && checkpoint(boardId);
  release(key, change);
  const next = withArea(spec, change);
  box && place(boardId, [{ id: key, ...box }], false);
  writeContent(boardId, key, serializeComponent(next));
  pushRow(item, next);
}

export function endResize(boardId: string, item: Item, grip: Resize) {
  const sides = sidesOf(grip);
  const box = { x: Math.round(item.x), y: Math.round(item.y), w: Math.round(item.w), h: Math.round(item.h) };
  areaView.dragging = null;
  areaView.dragSides = NO_SIDES;
  commitArea(boardId, item.id, { ...(sides.w && { w: box.w }), ...(sides.h && { h: box.h }) }, box, false);
}

export function hugArea(boardId: string, item: Item, sides: Sides) {
  commitArea(boardId, item.id, { ...(sides.w && { w: null }), ...(sides.h && { h: null }) }, null, true);
}

export function fixSide(boardId: string, item: Item, side: keyof Sides, value: number) {
  const box = { x: item.x, y: item.y, w: side === 'w' ? value : item.w, h: side === 'h' ? value : item.h };
  commitArea(boardId, item.id, { [side]: value }, box, true);
}
