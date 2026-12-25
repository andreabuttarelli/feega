import { BRIDGE_READY, INSPECT, INSPECT_RESULT, TRACK, TRACKED, type Pick, type Rect, type Source } from '../messages';
import type { Point } from './flow-picks';
import type { MarkTarget } from './in-page';
import { pickOf, sourceText } from './page-bridge';

export type CardEvent = { source: unknown; data: { type?: string; id?: number; slot?: string; rect?: Rect | null; result?: Parameters<typeof pickOf>[0] } | null };

type CardWindow = { postMessage: (message: unknown, origin: string) => void };

type CardFrame = { card: string; win: CardWindow; origin: string };

type Deps = { frames: () => CardFrame[]; listen: (handler: (event: CardEvent) => void) => () => void; timeoutMs?: number };

const ANSWER_TIMEOUT_MS = 1500;
const LIVE_POLL_MS = 100;

export function cardBridge({ frames, listen, timeoutMs = ANSWER_TIMEOUT_MS }: Deps) {
  const waiting = new Map<number, (pick: Pick | null) => void>();
  let moved: (card: string, slot: string, rect: Rect | null) => void = () => undefined;
  let next = 0;
  const followed = new Map<string, Map<string, Record<string, unknown>>>();

  const frameOf = (card: string) => frames().find((one) => one.card === card) ?? null;

  async function liveFrame(card: string): Promise<CardFrame | null> {
    const until = Date.now() + timeoutMs;
    for (let found = frameOf(card); Date.now() < until; found = frameOf(card)) {
      if (found) {
        return found;
      }
      await new Promise((resolve) => setTimeout(resolve, LIVE_POLL_MS));
    }

    return frameOf(card);
  }

  function tell(card: string, slot: string, target: Record<string, unknown>) {
    const frame = frameOf(card);
    frame?.win.postMessage({ type: TRACK, slot, ...target }, frame.origin);
  }

  function keep(card: string, slot: string, target: Record<string, unknown>) {
    const slots = followed.get(card) ?? new Map();
    slots.set(slot, target);
    followed.set(card, slots);
    tell(card, slot, target);
  }

  function drop(card: string, slot: string, index?: number) {
    followed.get(card)?.delete(slot);
    tell(card, slot, { source: null, ...(index !== undefined && { index }) });
  }

  async function followAgain(card: string, reloaded: unknown) {
    const frame = await liveFrame(card);
    if (frame?.win === reloaded) {
      followed.get(card)?.forEach((target, slot) => tell(card, slot, target));
    }
  }

  async function ask(card: string, query: Point | { selector: string; index?: number }): Promise<Pick | null> {
    const frame = await liveFrame(card);
    if (!frame) {
      return null;
    }
    const id = ++next;

    return new Promise((resolve) => {
      const timer = setTimeout(() => (waiting.delete(id), resolve(null)), timeoutMs);
      waiting.set(id, (pick) => (clearTimeout(timer), resolve(pick)));
      frame.win.postMessage({ type: INSPECT, id, ...query }, frame.origin);
    });
  }

  const stop = listen((event) => {
    const data = event.data;
    if (data?.type === INSPECT_RESULT && frames().some((one) => one.win === event.source) && data.id !== undefined) {
      waiting.get(data.id)?.(pickOf(data.result ?? null));
      waiting.delete(data.id);
      return;
    }
    if (data?.type === BRIDGE_READY) {
      [...followed.keys()].forEach((card) => void followAgain(card, event.source));
      return;
    }
    const from = data?.type === TRACKED ? frames().find((one) => one.win === event.source) : undefined;
    if (from && data?.slot !== undefined) {
      moved(from.card, data.slot, data.rect ?? null);
    }
  });

  return {
    ready: (card: string) => frameOf(card) !== null,

    at: (card: string, point: Point): Promise<Pick | null> => ask(card, point),

    find: (card: string, selector: string, index?: number): Promise<Pick | null> => ask(card, { selector, index }),

    follow(card: string, slot: string, source: Source | null, index: number) {
      source ? keep(card, slot, { source: sourceText(source), index }) : drop(card, slot, index);
    },

    track(card: string, slot: string, target: MarkTarget | null) {
      target ? keep(card, slot, target) : drop(card, slot);
    },

    onmoved(handler: (card: string, slot: string, rect: Rect | null) => void) {
      moved = handler;
    },

    close: () => stop()
  };
}
