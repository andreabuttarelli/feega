import { MOUNT_STATUS } from '../messages';
import { PROBE_LARGE, PROBE_SMALL, fillOf, type Extent, type Fill } from './board-area';

export type ProbeFrame = { resize: (size: Extent) => void; close: () => void };

export type ProbeHost = {
  open: (url: string, size: Extent) => ProbeFrame;
  listen: (handler: (data: unknown) => void) => () => void;
};

const READY = 'ready';
const GIVE_UP_MS = 12000;
const OFF_SCREEN_PX = -20000;

type Heard = { type?: string; status?: string; viewport?: Extent; extent?: Extent };

const isExtent = (value: unknown): value is Extent => typeof (value as Extent | undefined)?.width === 'number' && typeof (value as Extent | undefined)?.height === 'number';

function measuredAt(data: unknown, size: Extent): Extent | null {
  const heard = data as Heard | null;
  const ours = heard?.type === MOUNT_STATUS && heard.status === READY && isExtent(heard.viewport) && isExtent(heard.extent);

  return ours && heard!.viewport!.width === size.width && heard!.viewport!.height === size.height ? heard!.extent! : null;
}

export const domHost = (frames: Set<Window>): ProbeHost => ({
  open: (url, size) => {
    const frame = document.createElement('iframe');
    frame.style.cssText = `position:fixed;left:${OFF_SCREEN_PX}px;top:0;border:0;opacity:0;pointer-events:none;width:${size.width}px;height:${size.height}px`;
    frame.tabIndex = -1;
    frame.setAttribute('aria-hidden', 'true');
    frame.src = url;
    document.body.append(frame);
    frame.addEventListener('load', () => frame.contentWindow && frames.add(frame.contentWindow));

    return {
      resize: (next) => ((frame.style.width = `${next.width}px`), (frame.style.height = `${next.height}px`)),
      close: () => (frame.contentWindow && frames.delete(frame.contentWindow), frame.remove())
    };
  },
  listen: (handler) => {
    const heard = (event: MessageEvent) => event.source && frames.has(event.source as Window) && handler(event.data);
    window.addEventListener('message', heard);

    return () => window.removeEventListener('message', heard);
  }
});

const defaultHost = domHost(new Set());

let line: Promise<unknown> = Promise.resolve();

function measure(url: string, host: ProbeHost, giveUpMs: number): Promise<Fill | null> {
  return new Promise((resolve) => {
    let frame: ProbeFrame | null = null;
    let small: Extent | null = null;
    const finish = (fill: Fill | null) => (clearTimeout(timer), stop(), frame?.close(), resolve(fill));
    const stop = host.listen((data) => {
      if (small === null) {
        small = measuredAt(data, PROBE_SMALL);
        small && frame?.resize(PROBE_LARGE);
        return;
      }
      const large = measuredAt(data, PROBE_LARGE);
      large && finish(fillOf(small, large));
    });
    const timer = setTimeout(() => finish(null), giveUpMs);
    frame = host.open(url, PROBE_SMALL);
  });
}

export function probeFill(url: string, host: ProbeHost = defaultHost, giveUpMs: number = GIVE_UP_MS): Promise<Fill | null> {
  const run = line.then(() => measure(url, host, giveUpMs));
  line = run.catch(() => null);

  return run;
}
