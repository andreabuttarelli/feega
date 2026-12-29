import { isLoginPath } from '../login-page';
import { FlowAudience, isHeadlessStep, StepKind, type AgentFinding, type LoadedFlow, type Step, type StepBox, type Viewport } from '../host/flow-record';
import type { Bounds } from './canvas-layout';
import { PHONE_MAX_WIDTH, RECORDED_CARD } from './flow-fold';
import { crossOrigin } from './external-pages';
import { parentOf } from './flow-branch';
import { FlowMark, StepStatus, stepKey, type Results } from './flow-status';
import { ArrowMark, SPINE_RADIUS, type Arrow, type Point, type Rect } from './flows';
import { roundedPath } from './flow-route';

export { RECORDED_CARD };
export const PHONE_CARD_W = 420;
export const PHONE_RADIUS_SHARE = 0.07;
export const RECORDED_GAP = 260;
export const RECORDED_ROW_GAP = 620;
export const RECORDED_PANEL_PAD = 56;
const RECORDED_FLOW_SPACE = 200;
export const RECORDED_CAPTION = 200;
export const BROKEN_ROOM = 400;
const RECORDED_BRANCH_GAP = RECORDED_CAPTION + 200;
export const RECORDED_BRANCH_PITCH = RECORDED_CARD.h + RECORDED_BRANCH_GAP;
const BRANCH_LABEL_RISE = 130;
const FORK_FROM_SHARE = 0.5;
const TITLE_SHARE = 2;
export const FRAME_GAP = 24;
export const HEADLESS_CARD_HEIGHT = 128;
const FINDINGS_HEAD = 100;
const FINDING_ROOM = 140;

export enum CardDetail {
  Brief = 'brief',
  Full = 'full'
}

export type RecordedFork = { key: string; label: string; box: StepBox | null };

export type RecordedCard = { key: string; flow: string; index: number; step: number; x: number; y: number; width: number; height: number; label: string; url: string; image: string | null; status: StepStatus; reason: string | null; login: boolean; box: StepBox | null; lost: boolean; scrolls: boolean; viewport: Viewport; fork: RecordedFork | null; radius: number | null; findings: AgentFinding[]; headless: boolean; kind: StepKind; endpoint?: string; detail?: string };

const shapeOf = (viewport: Viewport) => (viewport.w > 0 && viewport.w <= PHONE_MAX_WIDTH ? { w: PHONE_CARD_W, h: Math.round((PHONE_CARD_W * viewport.h) / viewport.w) } : RECORDED_CARD);

const radiusOf = (viewport: Viewport) => (viewport.w <= PHONE_MAX_WIDTH ? Math.round(PHONE_CARD_W * PHONE_RADIUS_SHARE) : null);

const coverOf = (card: RecordedCard) => {
  const k = Math.max(card.width / card.viewport.w, card.height / card.viewport.h);

  return { k, dx: (card.width - card.viewport.w * k) / 2 };
};

export type RecordedRow = { slug: string; id: string; name: string; x: number; y: number; width: number; height: number; panelHeight: number; mark: FlowMark; audience: FlowAudience; findings: AgentFinding[] };

export type RecordedBranch = { slug: string; id: string; name: string; parent: string; x: number; y: number; mark: FlowMark };

type Placement = { loaded: LoadedFlow; first: number; column: number; top: number; shape: { w: number; h: number }; fork: RecordedFork | null };

const branchColumns = (loaded: LoadedFlow): number => loaded.flow.from!.step + loaded.flow.steps.length - 1;

const firstLabel = (departure: Step, own: Step): string => (own.kind === StepKind.Navigate ? departure.label : `${departure.label} then ${own.label}`);

function cardsOf({ loaded, first, column, top, shape, fork }: Placement, origin: { x: number; y: number }, results: Results, detail: CardDetail): RecordedCard[] {
  const { flow, images } = loaded;
  const branched = first > 0;

  const allFindings = flow.findings ?? [];

  return flow.steps.flatMap((step, index) => {
    if (index < first) {
      return [];
    }
    const key = stepKey(flow.slug, index);
    const result = results[key];
    const at = column + index - first;
    const findings = allFindings.filter((item) => item.step === index);
    const headless = isHeadlessStep(step);
    const height = headless && detail === CardDetail.Brief ? HEADLESS_CARD_HEIGHT : shape.h;

    return [{ key, flow: flow.slug, index, step: branched ? index : index + 1, x: origin.x + at * (shape.w + RECORDED_GAP), y: top, width: shape.w, height, label: branched && index === first ? firstLabel(flow.steps[0], step) : step.label, url: step.url, image: images[step.image] ?? null, status: result?.status ?? StepStatus.NotRun, reason: result?.reason ?? null, login: isLoginPath(step.url.split('?')[0]) || (result?.login ?? false), box: step.box, lost: step.lost ?? false, scrolls: step.kind === StepKind.Scroll, viewport: flow.viewport, fork: index === first ? fork : null, radius: radiusOf(flow.viewport), findings, headless, kind: step.kind, endpoint: step.endpoint, detail: step.detail }];
  });
}

const reasonRoom = (loaded: LoadedFlow, results: Results, detail: CardDetail): number =>
  detail === CardDetail.Full && loaded.flow.steps.some((_, index) => results[stepKey(loaded.flow.slug, index)]?.status === StepStatus.Broken) ? BROKEN_ROOM : 0;

export function layoutRecorded(flows: LoadedFlow[], origin: { x: number; y: number }, results: Results, marks: Record<string, FlowMark>, detail = CardDetail.Brief): { cards: RecordedCard[]; rows: RecordedRow[]; branches: RecordedBranch[]; bounds: Bounds | null } {
  const cards: RecordedCard[] = [];
  const rows: RecordedRow[] = [];
  const branches: RecordedBranch[] = [];
  const all = flows.map((loaded) => loaded.flow);
  const tops = flows.filter((loaded) => parentOf(loaded.flow, all) === null);

  const ID_PREFIX: Record<FlowAudience, string> = {
    [FlowAudience.Human]: 'F',
    [FlowAudience.Agent]: 'A'
  };
  const counts: Record<FlowAudience, number> = {
    [FlowAudience.Human]: 0,
    [FlowAudience.Agent]: 0
  };

  let rowTop = origin.y;
  for (const top of tops) {
    const { flow } = top;
    const audience = flow.audience ?? FlowAudience.Human;
    const findings = flow.findings ?? [];
    counts[audience] += 1;
    const baseShape = shapeOf(flow.viewport);
    const allHeadless = flow.steps.length > 0 && flow.steps.every(isHeadlessStep);
    const shape = allHeadless && detail === CardDetail.Brief ? { w: baseShape.w, h: HEADLESS_CARD_HEIGHT } : baseShape;
    const own = flows.filter((loaded) => parentOf(loaded.flow, all) === flow);
    const mostFindings = Math.max(0, ...flow.steps.map((_, index) => findings.filter((item) => item.step === index).length));
    const room = detail === CardDetail.Full && mostFindings > 0 ? FINDINGS_HEAD + mostFindings * FINDING_ROOM : 0;
    const cardsTop = rowTop + RECORDED_ROW_GAP / TITLE_SHARE + room;
    const lanes = [top, ...own].map((loaded) => reasonRoom(loaded, results, detail));
    const reasons = lanes.reduce((sum, one) => sum + one, 0);
    const extra = own.length * (shape.h + RECORDED_BRANCH_GAP) + reasons;
    const columns = Math.max(flow.steps.length, ...own.map(branchColumns));
    const id = `${ID_PREFIX[audience]}${counts[audience]}`;
    const markOf = (slug: string) => marks[slug] ?? FlowMark.None;

    rows.push({ slug: flow.slug, id, name: flow.name, x: origin.x, y: rowTop, width: columns * shape.w + (columns - 1) * RECORDED_GAP, height: shape.h, panelHeight: RECORDED_ROW_GAP / TITLE_SHARE + shape.h + RECORDED_CAPTION + RECORDED_PANEL_PAD + extra + room, mark: markOf(flow.slug), audience, findings });
    cards.push(...cardsOf({ loaded: top, first: 0, column: 0, top: cardsTop, shape, fork: null }, origin, results, detail));

    for (const [order, branch] of own.entries()) {
      const forkAt = branch.flow.from!.step - 1;
      const forkCard = cards.find((card) => card.key === stepKey(flow.slug, forkAt));
      const above = lanes.slice(0, order + 1).reduce((sum, one) => sum + one, 0);
      const branchTop = cardsTop + (order + 1) * (shape.h + RECORDED_BRANCH_GAP) + above;
      const fork = forkCard ? { key: forkCard.key, label: branch.flow.steps[0].label, box: branch.flow.steps[0].box } : null;
      const drawn = cardsOf({ loaded: branch, first: 1, column: forkAt + 1, top: branchTop, shape, fork }, origin, results, detail);

      cards.push(...drawn);
      branches.push({ slug: branch.flow.slug, id: `${id}.${order + 1}`, name: branch.flow.name, parent: flow.slug, x: drawn[0]?.x ?? origin.x, y: branchTop - BRANCH_LABEL_RISE, mark: markOf(branch.flow.slug) });
    }
    rowTop += shape.h + RECORDED_ROW_GAP + RECORDED_FLOW_SPACE + extra + room;
  }
  if (cards.length === 0) {
    return { cards, rows, branches, bounds: null };
  }
  const left = Math.min(...cards.map((c) => c.x));
  const top = Math.min(...rows.map((r) => r.y));
  const right = Math.max(...cards.map((c) => c.x + c.width));
  const bottom = Math.max(...cards.map((c) => c.y + c.height));

  return { cards, rows, branches, bounds: { x: left, y: top, width: right - left, height: bottom - top } };
}

function sourceOf(card: RecordedCard): Rect | null {
  if (!card.box) {
    return null;
  }
  const { k, dx } = coverOf(card);
  const { w, h } = card.viewport;
  const source = { x: card.x + dx + card.box.x * w * k, y: card.y + card.box.y * h * k, w: card.box.w * w * k, h: card.box.h * h * k };

  return source;
}

const meets = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

const spanOf = (a: Point, b: Point): Rect => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) });

const rectOfCard = (card: RecordedCard): Rect => ({ x: card.x, y: card.y, w: card.width, h: card.height });

function routeOf(start: Point, end: Point, card: RecordedCard, to: RecordedCard, others: RecordedCard[]): Point[] {
  const blockers = others.filter((other) => other !== card && other !== to).map(rectOfCard);
  const left = card.x + card.width;
  const candidates = [(left + to.x) / 2, left + FRAME_GAP, to.x - FRAME_GAP];
  const route = (exitX: number) => [start, { x: exitX, y: start.y }, { x: exitX, y: end.y }, end];
  const clear = (points: Point[]) => points.slice(1).every((point, i) => !blockers.some((blocker) => meets(spanOf(points[i], point), blocker)));
  const free = candidates.find((exitX) => clear(route(exitX)));

  return route(free ?? candidates[0]);
}

const SCROLL_FROM_SHARE = 0.18;

function arrowBetween(card: RecordedCard, to: RecordedCard, others: RecordedCard[]): Arrow {
  const source = card.scrolls ? null : sourceOf(card);
  const scrollFrom = { x: card.x + card.width / 2, y: card.y + card.height * SCROLL_FROM_SHARE };
  const from = card.scrolls ? scrollFrom : source ? { x: source.x + source.w, y: source.y + source.h / 2 } : { x: card.x + card.width + FRAME_GAP, y: card.y + card.height / 2 };
  const end = { x: to.x - FRAME_GAP, y: to.y + to.height / 2 };
  const label = to.label;

  return { key: `${card.key}>${to.key}`, from, to: end, d: roundedPath(routeOf(from, end, card, to, others), SPINE_RADIUS), heading: { x: 1, y: 0 }, dot: from, source, links: [{ label, source }], target: to.key, nav: null, tree: false, ...(source ? { anchored: true } : {}), ...(card.scrolls ? { mark: ArrowMark.Scroll } : {}), ...(crossOrigin(card.url, to.url) ? { cross: true } : {}) };
}

function forkArrow(fork: RecordedCard, to: RecordedCard): Arrow {
  const from = { x: fork.x + fork.width * FORK_FROM_SHARE, y: fork.y + fork.height + FRAME_GAP };
  const end = { x: to.x - FRAME_GAP, y: to.y + to.height / 2 };

  return { key: `${fork.key}>${to.key}`, from, to: end, d: `M ${from.x} ${from.y} V ${end.y} H ${end.x}`, heading: { x: 1, y: 0 }, dot: from, source: null, links: [{ label: to.fork!.label, source: null }], target: to.key, nav: null, tree: false, ...(crossOrigin(fork.url, to.url) ? { cross: true } : {}) };
}

export function recordedArrows(cards: RecordedCard[]): Arrow[] {
  const arrows: Arrow[] = [];

  for (const card of cards) {
    const next = cards.find((c) => c.flow === card.flow && c.index === card.index + 1);
    if (next) {
      arrows.push(arrowBetween(card, next, cards));
    }
    const forked = card.fork && cards.find((c) => c.key === card.fork!.key);
    if (forked && card.fork) {
      arrows.push(forkArrow(forked, card));
    }
  }

  return arrows;
}

const forkOrigin = (to: RecordedCard, cards: RecordedCard[]): Rect | null => {
  const fork = cards.find((card) => card.key === to.fork?.key);

  return fork?.image ? sourceOf({ ...fork, box: to.fork!.box }) : null;
};

function onElement(arrow: Arrow, cards: RecordedCard[]): Arrow {
  const to = cards.find((card) => card.key === arrow.target)!;
  const named = { ...arrow, target: `step ${to.step}` };
  const source = arrow.key === `${to.fork?.key}>${to.key}` ? forkOrigin(to, cards) : null;
  if (!source) {
    return named;
  }
  const from = { x: source.x + source.w / 2, y: source.y + source.h };

  return { ...named, from, dot: from, source, anchored: true, d: `M ${from.x} ${from.y} V ${arrow.to.y} H ${arrow.to.x}`, links: [{ label: to.fork!.label, source }] };
}

const ringable = (cards: RecordedCard[]) => cards.map((card) => (card.image ? card : { ...card, box: null }));

export function elementArrows(cards: RecordedCard[]): Arrow[] {
  const drawn = ringable(cards);

  return recordedArrows(drawn).map((arrow) => onElement(arrow, drawn));
}

export const endRings = (cards: RecordedCard[]): Rect[] =>
  cards.flatMap((card) => {
    const goesOn = cards.some((next) => next.flow === card.flow && next.index === card.index + 1);
    const source = goesOn || card.scrolls || !card.image ? null : sourceOf(card);

    return source ? [source] : [];
  });
