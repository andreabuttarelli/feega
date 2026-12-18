import { isLoginPath } from '../login-page';
import type { LoadedFlow, StepRect, Viewport } from '../host/flow-record';
import type { Bounds } from './canvas-layout';
import { crossOrigin } from './external-pages';
import { FlowMark, StepStatus, stepKey, type Results } from './flow-status';
import { DOT_GAP, type Arrow } from './flows';

export const RECORDED_CARD = { w: 960, h: 600 };
export const PHONE_CARD_W = 420;
export const RECORDED_GAP = 260;
export const RECORDED_ROW_GAP = 620;
export const RECORDED_PANEL_PAD = 80;
const RECORDED_FLOW_SPACE = 200;
export const RECORDED_CAPTION = 200;
const PHONE_MAX_WIDTH = 600;
const TITLE_SHARE = 2;
const CURVE_REACH_MIN = 80;

export type RecordedCard = { key: string; flow: string; index: number; step: number; x: number; y: number; width: number; height: number; label: string; url: string; image: string | null; status: StepStatus; reason: string | null; login: boolean; rect: StepRect | null; viewport: Viewport };

const shapeOf = (viewport: Viewport) => (viewport.w <= PHONE_MAX_WIDTH ? { w: PHONE_CARD_W, h: Math.round((PHONE_CARD_W * viewport.h) / viewport.w) } : RECORDED_CARD);

const coverOf = (card: RecordedCard) => {
  const k = Math.max(card.width / card.viewport.w, card.height / card.viewport.h);

  return { k, dx: (card.width - card.viewport.w * k) / 2 };
};

export type RecordedRow = { slug: string; id: string; name: string; x: number; y: number; width: number; height: number; panelHeight: number; mark: FlowMark };

export function layoutRecorded(flows: LoadedFlow[], origin: { x: number; y: number }, results: Results, marks: Record<string, FlowMark>): { cards: RecordedCard[]; rows: RecordedRow[]; bounds: Bounds | null } {
  const cards: RecordedCard[] = [];
  const rows: RecordedRow[] = [];

  let rowTop = origin.y;
  for (const [position, { flow, images }] of flows.entries()) {
    const shape = shapeOf(flow.viewport);
    const cardHeight = shape.h;
    const width = flow.steps.length * shape.w + (flow.steps.length - 1) * RECORDED_GAP;
    rows.push({ slug: flow.slug, id: `F${position + 1}`, name: flow.name, x: origin.x, y: rowTop, width, height: cardHeight, panelHeight: RECORDED_ROW_GAP / TITLE_SHARE + cardHeight + RECORDED_CAPTION + RECORDED_PANEL_PAD, mark: marks[flow.slug] ?? FlowMark.None });
    flow.steps.forEach((step, index) => {
      const key = stepKey(flow.slug, index);
      const result = results[key];
      cards.push({ key, flow: flow.slug, index, step: index + 1, x: origin.x + index * (shape.w + RECORDED_GAP), y: rowTop + RECORDED_ROW_GAP / TITLE_SHARE, width: shape.w, height: cardHeight, label: step.label, url: step.url, image: images[step.image] ?? null, status: result?.status ?? StepStatus.NotRun, reason: result?.reason ?? null, login: isLoginPath(step.url.split('?')[0]) || (result?.login ?? false), rect: step.rect, viewport: flow.viewport });
    });
    rowTop += cardHeight + RECORDED_ROW_GAP + RECORDED_FLOW_SPACE;
  }
  if (cards.length === 0) {
    return { cards, rows, bounds: null };
  }
  const left = Math.min(...cards.map((c) => c.x));
  const top = Math.min(...rows.map((r) => r.y));
  const right = Math.max(...cards.map((c) => c.x + c.width));
  const bottom = Math.max(...cards.map((c) => c.y + c.height));

  return { cards, rows, bounds: { x: left, y: top, width: right - left, height: bottom - top } };
}

export function recordedArrows(cards: RecordedCard[]): Arrow[] {
  const arrows: Arrow[] = [];

  for (const card of cards) {
    const next = cards.find((c) => c.flow === card.flow && c.index === card.index + 1);
    if (!next) {
      continue;
    }
    const { k, dx } = coverOf(card);
    const source = card.rect ? { x: card.x + dx + card.rect.x * k, y: card.y + card.rect.y * k, w: card.rect.w * k, h: card.rect.h * k } : null;
    const from = source ? { x: source.x + source.w + DOT_GAP, y: source.y + source.h / 2 } : { x: card.x + card.width, y: card.y + card.height / 2 };
    const to = { x: next.x, y: next.y + next.height / 2 };
    const mid = from.x + Math.max(CURVE_REACH_MIN, (to.x - from.x) / 2);

    arrows.push({ key: `${card.key}>${next.key}`, from, to, d: `M ${from.x} ${from.y} H ${mid} V ${to.y} H ${to.x}`, heading: { x: 1, y: 0 }, dot: from, source, links: [{ label: next.label, source }], target: next.key, nav: null, tree: false, ...(crossOrigin(card.url, next.url) ? { cross: true } : {}) });
  }

  return arrows;
}
