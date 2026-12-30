import type { Pick, Rect } from '../messages';
import type { AgentVersion } from '../agent-version';
import { agentContexts } from './agent-context';
import { sourceText } from './page-bridge';
import type { CanvasView } from './canvas-view';
import { SIZES, type Size } from './sizes';

export type Point = { x: number; y: number };

export type CardPick = { card: string; pick: Pick };

export enum PickMode {
  Replace = 'replace',
  Toggle = 'toggle',
  Add = 'add'
}

export enum Company {
  Alone = 'alone',
  Others = 'others'
}

const NOT_A_FILE = '(';

export const isElement = (pick: Pick | null): pick is Pick => pick !== null && !pick.source.file.startsWith(NOT_A_FILE);

export const slotOf = (pick: Pick): string => `${sourceText(pick.source)}#${pick.instanceIndex}`;

export const staleAgainst = (held: Pick | undefined, now: Pick): boolean => !held || slotOf(held) !== slotOf(now) || JSON.stringify(held.styles) !== JSON.stringify(now.styles);

export function pointInCard(client: Point, box: { left: number; top: number; width: number }, cardWidth: number): Point {
  const zoom = box.width / cardWidth;

  return { x: (client.x - box.left) / zoom, y: (client.y - box.top) / zoom };
}

export const worldRect = (card: Point, rect: Rect): Rect => ({ x: card.x + rect.x, y: card.y + rect.y, width: rect.width, height: rect.height });

export const screenRect = (rect: Rect, view: CanvasView): Rect => ({ x: rect.x * view.scale + view.x, y: rect.y * view.scale + view.y, width: rect.width * view.scale, height: rect.height * view.scale });

export const withinView = (rect: Rect, view: CanvasView, port: { w: number; h: number }): boolean => {
  const box = screenRect(rect, view);

  return box.x >= 0 && box.y >= 0 && box.x + box.width <= port.w && box.y + box.height <= port.h;
};

const sameSlot = (a: CardPick, b: CardPick) => a.card === b.card && slotOf(a.pick) === slotOf(b.pick);

export function picksAfter(current: CardPick[], next: CardPick, mode: PickMode): CardPick[] {
  const here = current.filter((one) => one.card === next.card);
  const held = here.some((one) => sameSlot(one, next));
  const rows: Record<PickMode, () => CardPick[]> = {
    [PickMode.Replace]: () => [next],
    [PickMode.Add]: () => (held ? here : [...here, next]),
    [PickMode.Toggle]: () => (held ? here.filter((one) => !sameSlot(one, next)) : [...here, next])
  };

  return rows[mode]();
}

export function picksWith(held: CardPick[], shown: CardPick, company: Company): CardPick[] | null {
  const place = held.findIndex((one) => sameSlot(one, shown));
  if (place >= 0 && company === Company.Others) {
    return staleAgainst(held[place].pick, shown.pick) ? held.with(place, shown) : null;
  }

  return held.length === 1 && !staleAgainst(held[0].pick, shown.pick) ? null : [shown];
}

export type CardView = { route: string; width: number; size: Size; version?: AgentVersion | null };

export const askViewOf = (picks: Pick[], card: CardView, version?: AgentVersion | null): string =>
  agentContexts(picks, { route: card.route, width: card.width, breakpoint: SIZES[card.size].label, version: card.version ?? version ?? undefined });
