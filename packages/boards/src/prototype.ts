import { parseView } from './view';

export enum DirectionState {
  Empty = 'empty',
  Drawing = 'drawing',
  Ready = 'ready',
  Broken = 'broken'
}

export enum SourceKind {
  Frame = 'frame',
  Variant = 'variant',
  Page = 'page'
}

export type DirectionMark = { idea: string; state: DirectionState; isNow?: true; reason?: string };

export type DirectionSource = { kind: SourceKind; ref: string };

export type Direction = DirectionMark & { id: string; name: string; source: DirectionSource; picture?: string; facts?: string[] };

export type Prototype = { id: string; board: string; title: string; directions: Direction[] };

type MarkedItem = { id: string; name?: string; content: string; direction?: DirectionMark };

type MarkedBoard = { id: string; title: string; items: MarkedItem[] };

const MAX_LINE = 240;

const STATES = new Set<unknown>(Object.values(DirectionState));

const lineOf = (value: unknown): string => (typeof value === 'string' ? value.trim().slice(0, MAX_LINE) : '');

export function markOf(raw: any): DirectionMark | null {
  if (!raw || !STATES.has(raw.state)) {
    return null;
  }
  const reason = raw.state === DirectionState.Broken ? lineOf(raw.reason) : '';

  return { idea: lineOf(raw.idea), state: raw.state, ...(raw.isNow === true && { isNow: true as const }), ...(reason && { reason }) };
}

function sourceOfItem(board: string, item: MarkedItem): DirectionSource {
  const view = parseView(item.content);
  if (!view) {
    return { kind: SourceKind.Frame, ref: `${board}/${item.id}` };
  }

  return view.variant ? { kind: SourceKind.Variant, ref: view.variant } : { kind: SourceKind.Page, ref: view.route };
}

export function prototypeOf(board: MarkedBoard): Prototype | null {
  const directions = board.items.flatMap((item) => (item.direction ? [{ ...item.direction, id: item.id, name: item.name ?? item.id, source: sourceOfItem(board.id, item) }] : []));

  return directions.length ? { id: board.id, board: board.id, title: board.title, directions } : null;
}
