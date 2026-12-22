import { guarded } from '../page-effects';
import { BRIDGE_READY, LOCATION } from '../messages';
import { pageUrlOf, routeOf } from './app-address';
import { routeFromFrame } from './external-pages';
import { replayOnFrame, shotOf } from './canvas-shot';
import type { ExternalPicture, ReplayDriver } from './flow-replay';
import type { Viewport } from '../host/flow-record';

const LOAD_TIMEOUT_MS = 20000;
const SETTLE_MS = 600;
export const ARRIVAL_GRACE_MS = 1500;
export const ARRIVAL_CAP_MS = 60000;

export const arrivalWait = (until: string | undefined, reached: string): number => (until && reached !== until ? ARRIVAL_CAP_MS : ARRIVAL_GRACE_MS);

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const isArrivalMessage = (type: unknown): boolean => type === BRIDGE_READY || type === LOCATION;

export const isArrival = (route: string, leaving: string | undefined): boolean => route !== leaving;

const loaded = (frame: HTMLIFrameElement) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, LOAD_TIMEOUT_MS);
    frame.addEventListener('load', () => (clearTimeout(timer), resolve()), { once: true });
  });

function arrival(frame: HTMLIFrameElement, base: string, leaving?: string) {
  let stop = () => undefined as void;
  const route = new Promise<string>((resolve) => {
    const heard = (event: MessageEvent) => {
      if (event.source === frame.contentWindow && isArrivalMessage(event.data?.type) && !event.data.focus) {
        const route = routeFromFrame(event.origin, event.data.path ?? '/');
        if (isArrival(routeOf(route, base), leaving)) {
          resolve(route);
        }
      }
    };
    window.addEventListener('message', heard);
    stop = () => window.removeEventListener('message', heard);
  });

  return { route, stop: () => stop() };
}

export function frameDriver(frame: HTMLIFrameElement, base: string): ReplayDriver {
  let here: string | undefined;

  return {
    async open(url) {
      const ready = loaded(frame);
      const arrived = arrival(frame, base);
      frame.src = pageUrlOf(url, base);
      await ready;
      const landed = await Promise.race([arrived.route, pause(SETTLE_MS).then(() => undefined)]);
      arrived.stop();
      await pause(SETTLE_MS);

      here = landed === undefined ? undefined : routeOf(landed, base);

      return here;
    },
    async act(step) {
      const ready = loaded(frame);
      const arrived = arrival(frame, base, step.until && step.until !== here ? here : undefined);
      const replayed = await Promise.race([replayOnFrame(frame, step), arrived.route.then((url) => ({ ok: true, url }))]);
      const wait = arrivalWait(step.until, routeOf(replayed.url ?? '', base));
      const late = replayed.ok ? await Promise.race([arrived.route, pause(wait).then(() => undefined)]) : undefined;
      const done = late === undefined ? replayed : { ...replayed, url: late };
      arrived.stop();
      await Promise.race([ready, pause(SETTLE_MS)]);

      here = done.url ? routeOf(done.url, base) : here;

      return done.url ? { ...done, url: routeOf(done.url, base) } : done;
    },
    shot: () => shotOf(frame)
  };
}

export function hiddenDriver(base: string, viewport: Viewport, external?: (url: string) => Promise<ExternalPicture>): ReplayDriver & { close: () => void } {
  const frame = guarded(document.createElement('iframe'));
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.style.cssText = `position:fixed;left:0;top:0;width:${viewport.w}px;height:${viewport.h}px;border:0;opacity:0;pointer-events:none;z-index:-1`;
  document.body.appendChild(frame);

  return { ...frameDriver(frame, base), external, close: () => frame.remove() };
}
