import { GRID_COLUMNS } from './dashboard-spec';

export type Spec = { title?: unknown; blocks: unknown[]; [key: string]: unknown };
export type Card = Record<string, unknown>;
export type Edited = { ok: true; spec: Spec; removed?: Card } | { ok: false; problem: string };

export const CARD_COLUMNS_MAX = 4;
const SPAN_PER_COLUMN = GRID_COLUMNS / CARD_COLUMNS_MAX;

export const spanOfColumns = (columns: number): number => Math.min(CARD_COLUMNS_MAX, Math.max(1, Math.round(columns))) * SPAN_PER_COLUMN;

export const columnsOfSpan = (span: number): number => Math.min(CARD_COLUMNS_MAX, Math.max(1, Math.round(span / SPAN_PER_COLUMN)));

const outside = (spec: Spec, at: number): Edited | null => (Number.isInteger(at) && at >= 0 && at < spec.blocks.length ? null : { ok: false, problem: `There is no card ${at}. The view has ${spec.blocks.length} cards, numbered from 0` });

const withBlocks = (spec: Spec, blocks: unknown[]): Spec => ({ ...spec, blocks });

export function updateCard(spec: Spec, at: number, patch: Card): Edited {
  const refused = outside(spec, at);
  if (refused) {
    return refused;
  }
  const merged = Object.fromEntries(Object.entries({ ...(spec.blocks[at] as Card), ...patch }).filter(([, value]) => value !== null));

  return { ok: true, spec: withBlocks(spec, spec.blocks.map((card, index) => (index === at ? merged : card))) };
}

export function moveCard(spec: Spec, from: number, to: number): Edited {
  const refused = outside(spec, from) ?? outside(spec, to);
  if (refused) {
    return refused;
  }
  const rest = spec.blocks.filter((_, index) => index !== from);

  return { ok: true, spec: withBlocks(spec, [...rest.slice(0, to), spec.blocks[from], ...rest.slice(to)]) };
}

export function addCard(spec: Spec, card: Card, at: number = spec.blocks.length): Edited {
  const place = Math.min(Math.max(0, at), spec.blocks.length);

  return { ok: true, spec: withBlocks(spec, [...spec.blocks.slice(0, place), card, ...spec.blocks.slice(place)]) };
}

export function removeCard(spec: Spec, at: number): Edited {
  const refused = outside(spec, at);
  if (refused) {
    return refused;
  }
  if (spec.blocks.length === 1) {
    return { ok: false, problem: 'A view keeps at least one card. Delete the view instead' };
  }

  return { ok: true, spec: withBlocks(spec, spec.blocks.filter((_, index) => index !== at)), removed: spec.blocks[at] as Card };
}

export const resizeCard = (spec: Spec, at: number, columns: number): Edited => updateCard(spec, at, { span: spanOfColumns(columns) });
