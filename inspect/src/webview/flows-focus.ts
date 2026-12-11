import type { Bounds, CanvasFrame } from './canvas-layout';
import type { FlowEdge } from './flows';
import type { RecordedCard } from './recorded-layout';
import { Size } from './sizes';

export enum FocusKind {
  Flow = 'flow',
  Card = 'card',
  Source = 'source'
}

export type FlowsFocus = { kind: FocusKind.Flow; slug: string } | { kind: FocusKind.Card; key: string } | { kind: FocusKind.Source; route: string; file: string; line: number };

export type FocusWorld = { frames: CanvasFrame[]; recorded: RecordedCard[]; edges: FlowEdge[] };

export type Landing = { bounds: Bounds; arrow: string | null; expand: string | null };

const FLOW_CARD_PREFIX = 'flow:';
const NAME_ROOM = 150;

const boundsOf = (boxes: Bounds[]): Bounds => {
  const left = Math.min(...boxes.map((b) => b.x));
  const top = Math.min(...boxes.map((b) => b.y));

  return { x: left, y: top, width: Math.max(...boxes.map((b) => b.x + b.width)) - left, height: Math.max(...boxes.map((b) => b.y + b.height)) - top };
};

const landing = (bounds: Bounds, arrow: string | null = null, expand: string | null = null): Landing => ({ bounds, arrow, expand });

const pageOf = (frames: CanvasFrame[], route: string): CanvasFrame | undefined => frames.find((f) => f.route === route && f.size === Size.Desktop && !f.variant);

function ofFlow(slug: string, world: FocusWorld): Landing | null {
  const cards = world.recorded.filter((c) => c.flow === slug);
  if (cards.length === 0) {
    return null;
  }
  const row = boundsOf(cards);

  return landing({ ...row, y: row.y - NAME_ROOM, height: row.height + NAME_ROOM });
}

function ofCard(key: string, world: FocusWorld): Landing | null {
  const found = key.startsWith(FLOW_CARD_PREFIX) ? world.recorded.find((c) => c.key === key.slice(FLOW_CARD_PREFIX.length)) : world.frames.find((f) => f.key === key);

  return found ? landing({ x: found.x, y: found.y, width: found.width, height: found.height }) : null;
}

function ofSource(focus: { route: string; file: string; line: number }, world: FocusWorld): Landing | null {
  const page = pageOf(world.frames, focus.route);
  if (!page) {
    return null;
  }
  const edge = world.edges.find((e) => e.link?.file === focus.file && e.link.line === focus.line && (e.from === focus.route || e.nav));
  const target = edge ? pageOf(world.frames, edge.to) : undefined;
  if (!edge || !target) {
    return landing(boundsOf([page]));
  }

  return landing(boundsOf([page, target]), `${focus.route}>${edge.to}`, edge.nav && !edge.nav.expanded ? edge.nav.id : null);
}

export function landingOf(focus: FlowsFocus, world: FocusWorld): Landing | null {
  if (focus.kind === FocusKind.Flow) {
    return ofFlow(focus.slug, world);
  }

  return focus.kind === FocusKind.Card ? ofCard(focus.key, world) : ofSource(focus, world);
}
