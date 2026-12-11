import type { CommentDraft } from '../host/cloud-api';
import type { Source } from '../messages';
import { pinsOf, type Thread } from './comments';
import { selectorOfTarget, targetOfSelector, type Point, type Rect, type SnapTarget } from './snapshot-target';

export * from './snapshot-target';

const CLICK_SLACK_PX = 6;
const PAGE_LINE = 1;
const PAGE_COL = 1;
const SOURCE_TEXT = /^(.+):(\d+):(\d+)$/;

export type SnapAnchorBox = { src: string; x: number; y: number; w: number; h: number };

export type SnapPin = { id: string; number: number; rect: Rect };

export function pageRectOf(from: Point, to: Point, scale: number, page: { w: number; h: number }): Rect {
  const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max);
  const [x1, x2] = [from.x, to.x].map((v) => clamp(v / scale, page.w)).sort((a, b) => a - b);
  const [y1, y2] = [from.y, to.y].map((v) => clamp(v / scale, page.h)).sort((a, b) => a - b);
  const clicked = Math.abs(to.x - from.x) < CLICK_SLACK_PX && Math.abs(to.y - from.y) < CLICK_SLACK_PX;

  return clicked ? { x: Math.round(from.x / scale), y: Math.round(from.y / scale), w: 0, h: 0 } : { x: Math.round(x1), y: Math.round(y1), w: Math.round(x2 - x1), h: Math.round(y2 - y1) };
}

const contains = (box: Rect, point: Point) => point.x >= box.x && point.x <= box.x + box.w && point.y >= box.y && point.y <= box.y + box.h;

const centreOf = (rect: Rect): Point => ({ x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 });

const areaOf = (box: Rect) => box.w * box.h;

export function elementUnder(rect: Rect, anchors: SnapAnchorBox[]): string | null {
  const centre = centreOf(rect);
  const around = anchors.filter((anchor) => contains(anchor, centre));

  return around.sort((a, b) => areaOf(a) - areaOf(b))[0]?.src ?? null;
}

export function sourceOfText(text: string): Source | null {
  const found = SOURCE_TEXT.exec(text);

  return found ? { file: found[1], line: Number(found[2]), col: Number(found[3]) } : null;
}

export function snapDraftOf(text: string, target: SnapTarget, found: Source | null, fallbackFile: string): CommentDraft | null {
  const body = text.trim();
  if (!body) {
    return null;
  }

  return { body, selector: selectorOfTarget(target), sourceFile: found?.file ?? fallbackFile, sourceLine: found?.line ?? PAGE_LINE, sourceCol: found?.col ?? PAGE_COL };
}

export function pinsOnCard(threads: Thread[], card: string): SnapPin[] {
  const numbers = new Map(pinsOf(threads).map((pin) => [pin.id, pin.number]));

  return threads.flatMap(({ root }) => {
    const target = targetOfSelector(root.selector);
    const number = numbers.get(root.id);

    return target?.card === card && number !== undefined ? [{ id: root.id, number, rect: target.rect }] : [];
  });
}

export function pinAt(pins: SnapPin[], point: Point): SnapPin | null {
  const under = pins.filter((pin) => contains({ ...pin.rect, w: Math.max(pin.rect.w, CLICK_SLACK_PX), h: Math.max(pin.rect.h, CLICK_SLACK_PX) }, point));

  return under.sort((a, b) => areaOf(a.rect) - areaOf(b.rect))[0] ?? null;
}

export type SnapAsk = { target: SnapTarget; found: Source | null; fallback: string };
