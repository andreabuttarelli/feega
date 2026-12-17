import { INSPECT, INSPECT_RESULT, TRACK, TRACKED, type Pick, type Rect, type Source } from '../messages';
import type { Point } from './flow-picks';
import { pickOf, sourceText } from './page-bridge';

export type CardEvent = { source: unknown; data: { type?: string; id?: number; slot?: string; rect?: Rect | null; result?: Parameters<typeof pickOf>[0] } | null };

type CardWindow = { postMessage: (message: unknown, origin: string) => void };

type CardFrame = { card: string; win: CardWindow; origin: string };

type Deps = { frames: () => CardFrame[]; listen: (handler: (event: CardEvent) => void) => () => void; timeoutMs?: number };

const ANSWER_TIMEOUT_MS = 1500;

export function cardBridge({ frames, listen, timeoutMs = ANSWER_TIMEOUT_MS }: Deps) {
  const waiting = new Map<number, (pick: Pick | null) => void>();
  let moved: (card: string, slot: string, rect: Rect | null) => void = () => undefined;
  let next = 0;

  const frameOf = (card: string) => frames().find((one) => one.card === card) ?? null;

  const stop = listen((event) => {
    const data = event.data;
    if (data?.type === INSPECT_RESULT && frames().some((one) => one.win === event.source) && data.id !== undefined) {
      waiting.get(data.id)?.(pickOf(data.result ?? null));
      waiting.delete(data.id);
      return;
    }
    const from = data?.type === TRACKED ? frames().find((one) => one.win === event.source) : undefined;
    if (from && data?.slot !== undefined) {
      moved(from.card, data.slot, data.rect ?? null);
    }
  });

  return {
    at(card: string, point: Point): Promise<Pick | null> {
      const frame = frameOf(card);
      if (!frame) {
        return Promise.resolve(null);
      }
      const id = ++next;

      return new Promise((resolve) => {
        const timer = setTimeout(() => (waiting.delete(id), resolve(null)), timeoutMs);
        waiting.set(id, (pick) => (clearTimeout(timer), resolve(pick)));
        frame.win.postMessage({ type: INSPECT, id, x: point.x, y: point.y }, frame.origin);
      });
    },

    follow(card: string, slot: string, source: Source | null, index: number) {
      const frame = frameOf(card);
      frame?.win.postMessage({ type: TRACK, slot, source: source ? sourceText(source) : null, index }, frame.origin);
    },

    onmoved(handler: (card: string, slot: string, rect: Rect | null) => void) {
      moved = handler;
    },

    close: () => stop()
  };
}
