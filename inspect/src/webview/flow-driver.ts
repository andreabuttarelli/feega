import { BRIDGE_READY } from '../messages';
import { pageUrlOf, routeOf } from './app-address';
import { routeFromFrame } from './external-pages';
import { replayOnFrame, shotOf } from './canvas-shot';
import type { ReplayDriver } from './flow-replay';
import type { Viewport } from '../host/flow-record';

const LOAD_TIMEOUT_MS = 20000;
const SETTLE_MS = 600;
const ARRIVAL_GRACE_MS = 1500;
const ARRIVAL_CAP_MS = 15000;

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const loaded = (frame: HTMLIFrameElement) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, LOAD_TIMEOUT_MS);
    frame.addEventListener('load', () => (clearTimeout(timer), resolve()), { once: true });
  });

function arrival(frame: HTMLIFrameElement) {
  let stop = () => undefined as void;
  const route = new Promise<string>((resolve) => {
    const heard = (event: MessageEvent) => {
      if (event.source === frame.contentWindow && event.data?.type === BRIDGE_READY && !event.data.focus) {
        resolve(routeFromFrame(event.origin, event.data.path ?? '/'));
      }
    };
    window.addEventListener('message', heard);
    stop = () => window.removeEventListener('message', heard);
  });

  return { route, stop: () => stop() };
}

export function frameDriver(frame: HTMLIFrameElement, base: string): ReplayDriver {
  return {
    async open(url) {
      const ready = loaded(frame);
      const arrived = arrival(frame);
      frame.src = pageUrlOf(url, base);
      await ready;
      const landed = await Promise.race([arrived.route, pause(SETTLE_MS).then(() => undefined)]);
      arrived.stop();
      await pause(SETTLE_MS);

      return landed === undefined ? undefined : routeOf(landed, base);
    },
    async act(step) {
      const ready = loaded(frame);
      const arrived = arrival(frame);
      const replayed = await Promise.race([replayOnFrame(frame, step), arrived.route.then((url) => ({ ok: true, url }))]);
      const wait = step.until && routeOf(replayed.url ?? '', base) !== step.until ? ARRIVAL_CAP_MS : ARRIVAL_GRACE_MS;
      const late = replayed.ok ? await Promise.race([arrived.route, pause(wait).then(() => undefined)]) : undefined;
      const done = late === undefined ? replayed : { ...replayed, url: late };
      arrived.stop();
      await Promise.race([ready, pause(SETTLE_MS)]);

      return done.url ? { ...done, url: routeOf(done.url, base) } : done;
    },
    shot: () => shotOf(frame)
  };
}

export function hiddenDriver(base: string, viewport: Viewport): ReplayDriver & { close: () => void } {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.style.cssText = `position:fixed;left:0;top:0;width:${viewport.w}px;height:${viewport.h}px;border:0;opacity:0;pointer-events:none;z-index:-1`;
  document.body.appendChild(frame);

  return { ...frameDriver(frame, base), close: () => frame.remove() };
}
