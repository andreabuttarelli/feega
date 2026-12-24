import { roundedPath } from '../webview/flow-route';
import type { Arrow, Box, MapColumn, MapEdge, MapEntry, MapLayout, MapScreen, Placement, Point } from './types';

export const CARD_W = 425;
export const CROP_H = 266;
export const PICTURE_H = CROP_H;
export const HEAD_H = 36;
const CHIP_H = 26;
const CHIP_GAP = 6;
const CHIP_PAD = 26;
const CHAR_W = 7.4;
const COLUMN_GAP = 260;
const ROW_GAP = 64;
const FOLDER_GAP = 36;
const TOP = 130;
const LEFT = 40;
const MAX_COLUMN_H = 3400;
const ENTRY_W = 240;
const ENTRY_H = 64;
const ENTRY_GAP = 24;
const CORNER = 28;
const LANE_MARGIN = 24;
const SPREAD = 7;
const SPREAD_SLOTS = 9;

const chipWidth = (text: string): number => Math.min(CARD_W, text.length * CHAR_W + CHIP_PAD);

export function chipRows(texts: string[]): number {
  let rows = texts.length > 0 ? 1 : 0;
  let used = 0;
  for (const text of texts) {
    const width = chipWidth(text);
    if (used > 0 && used + width + CHIP_GAP > CARD_W) {
      rows++;
      used = 0;
    }
    used += width + CHIP_GAP;
  }

  return rows;
}

export function chipTexts(screen: MapScreen): string[] {
  const named = screen.states.slice(0, 4).map((state) => state.text);
  const rest = screen.states.length - named.length + screen.moreStates;

  return rest > 0 ? [...named, `${rest} more ${rest === 1 ? 'state' : 'states'}`] : named;
}

const heightOf = (picture: number): number => HEAD_H + picture;

export const TILE_W = 128;
export const TILE_H = 96;
export const TILE_LABEL_H = 28;
export const TILE_GAP = 8;
export const TILES_PER_ROW = Math.floor((CARD_W + TILE_GAP) / (TILE_W + TILE_GAP));
export const treeHeight = (count: number): number => (count === 0 ? 0 : TILE_GAP + Math.ceil(count / TILES_PER_ROW) * (TILE_H + TILE_LABEL_H + TILE_GAP));

type Slot = { id: string; col: number; box: Box; pic: number };

function columnsOf(screens: MapScreen[]): { depth: number; screens: MapScreen[] }[] {
  const depths = [...new Set(screens.map((screen) => (screen.depth < 0 ? Number.MAX_SAFE_INTEGER : screen.depth)))].sort((a, b) => a - b);

  return depths.map((depth) => ({ depth, screens: screens.filter((screen) => (screen.depth < 0 ? Number.MAX_SAFE_INTEGER : screen.depth) === depth).sort((a, b) => a.folder.localeCompare(b.folder) || a.route.localeCompare(b.route)) }));
}

function placeScreens(screens: MapScreen[], firstCol: number, pictures: Pictures, below: Pictures): { slots: Slot[]; titles: Map<number, string> } {
  const slots: Slot[] = [];
  const titles = new Map<number, string>();
  let col = firstCol;

  for (const group of columnsOf(screens)) {
    titles.set(col, group.depth === Number.MAX_SAFE_INTEGER ? 'no way in found' : `step ${group.depth}`);
    let y = TOP;
    let folder = '';
    for (const screen of group.screens) {
      y += folder !== '' && folder !== screen.folder ? FOLDER_GAP : 0;
      const pic = pictures[screen.route] ?? PICTURE_H;
      const height = heightOf(pic) + (below[screen.route] ?? 0);
      if (y > TOP && y + height - TOP > MAX_COLUMN_H) {
        col++;
        y = TOP;
      }
      slots.push({ id: screen.route, col, box: { x: 0, y, w: CARD_W, h: height }, pic });
      y += height + ROW_GAP;
      folder = screen.folder;
    }
    col++;
  }

  return { slots, titles };
}

function placeEntries(entries: MapEntry[], edges: MapEdge[], at: Map<string, Slot>): Slot[] {
  const wanted = entries.map((entry) => {
    const target = edges.find((edge) => edge.from === entry.id);
    const slot = target ? at.get(target.to) : undefined;

    return { entry, y: slot ? slot.box.y + CROP_H / 2 - ENTRY_H / 2 : TOP };
  });
  wanted.sort((a, b) => a.y - b.y);
  let floor = TOP;

  return wanted.map(({ entry, y }) => {
    const top = Math.max(y, floor);
    floor = top + ENTRY_H + ENTRY_GAP;

    return { id: entry.id, col: 0, box: { x: 0, y: top, w: ENTRY_W, h: ENTRY_H }, pic: ENTRY_H };
  });
}

const middleOf = (slot: Slot, entry: boolean): number => slot.box.y + (entry ? ENTRY_H : CROP_H) / 2;

function clearY(blocks: Box[], wanted: number): number {
  const taken = (y: number) => blocks.some((block) => y > block.y - LANE_MARGIN && y < block.y + block.h + LANE_MARGIN);
  if (!taken(wanted)) {
    return wanted;
  }
  const options = blocks.flatMap((block) => [block.y - LANE_MARGIN, block.y + block.h + LANE_MARGIN]).filter((y) => !taken(y));

  return options.reduce((best, y) => (Math.abs(y - wanted) < Math.abs(best - wanted) ? y : best), options[0] ?? wanted);
}

export type Pictures = Record<string, number>;

export function layoutMap(entries: MapEntry[], screens: MapScreen[], edges: MapEdge[], pictures: Pictures = {}, below: Pictures = {}): MapLayout {
  const entryCols = entries.length > 0 ? 1 : 0;
  const { slots: screenSlots, titles } = placeScreens(screens, entryCols, pictures, below);
  const byId = new Map(screenSlots.map((slot) => [slot.id, slot]));
  const entrySlots = placeEntries(entries, edges, byId);
  const slots = [...entrySlots, ...screenSlots];
  const lastCol = Math.max(0, ...slots.map((slot) => slot.col));
  const width = (col: number) => (col === 0 && entryCols === 1 ? ENTRY_W : CARD_W);
  const xs: number[] = [];
  let x = LEFT;
  for (let col = 0; col <= lastCol; col++) {
    xs.push(x);
    x += width(col) + COLUMN_GAP;
  }
  slots.forEach((slot) => (slot.box.x = xs[slot.col]));

  const placements: Placement[] = slots.map((slot) => ({ id: slot.id, box: slot.box, picture: { x: slot.box.x, y: slot.box.y, w: slot.box.w, h: slot.pic } }));
  const slotOf = new Map(slots.map((slot) => [slot.id, slot]));
  const spread = new Map<number, number>();
  const arrows: Arrow[] = [];

  for (const edge of edges) {
    const from = slotOf.get(edge.from);
    const to = slotOf.get(edge.to);
    if (!from || !to || to.col < from.col) {
      continue;
    }
    if (to.col === from.col) {
      const slot = (spread.get(-from.col - 1) ?? 0) + 1;
      spread.set(-from.col - 1, slot);
      const gx = xs[from.col] - COLUMN_GAP / 2 + ((slot % SPREAD_SLOTS) - SPREAD_SLOTS / 2) * SPREAD;
      const sy = middleOf(from, false);
      const ey = middleOf(to, false);
      const loop: Point[] = [{ x: from.box.x, y: sy }, { x: gx, y: sy }, { x: gx, y: ey }, { x: to.box.x, y: ey }];
      arrows.push({ id: edge.id, from: edge.from, to: edge.to, d: roundedPath(loop, CORNER), points: loop, quiet: false });
      continue;
    }
    const start: Point = { x: from.box.x + width(from.col), y: middleOf(from, from.col === 0 && entryCols === 1) };
    const end: Point = { x: to.box.x, y: middleOf(to, false) };
    const slot = (spread.get(from.col) ?? 0) + 1;
    spread.set(from.col, slot);
    const out = xs[from.col] + width(from.col) + COLUMN_GAP / 2 + ((slot % SPREAD_SLOTS) - SPREAD_SLOTS / 2) * SPREAD;
    const into = xs[to.col] - COLUMN_GAP / 2 + ((slot % SPREAD_SLOTS) - SPREAD_SLOTS / 2) * SPREAD;
    const between = slots.filter((one) => one.col > from.col && one.col < to.col).map((one) => one.box);
    const lane = between.length === 0 ? null : clearY(between, end.y);
    const points: Point[] = lane === null ? [start, { x: out, y: start.y }, { x: out, y: end.y }, end] : [start, { x: out, y: start.y }, { x: out, y: lane }, { x: into, y: lane }, { x: into, y: end.y }, end];
    arrows.push({ id: edge.id, from: edge.from, to: edge.to, d: roundedPath(points, CORNER), points, quiet: false });
  }

  const columns: MapColumn[] = [...(entryCols === 1 ? [{ x: xs[0], w: ENTRY_W, title: 'ways in' }] : []), ...[...titles].map(([col, title]) => ({ x: xs[col], w: CARD_W, title }))];
  const bottom = Math.max(TOP, ...slots.map((slot) => slot.box.y + slot.box.h));

  return { placements, arrows, columns, width: x - COLUMN_GAP + LEFT, height: bottom + 160 };
}
