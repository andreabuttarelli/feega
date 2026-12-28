import { BRIDGE_READY, LOCATION, SCROLL_AT, SCROLL_SYNC, SCROLL_TO } from '../../messages';

type Frame = HTMLIFrameElement | undefined;

type Ports = { frames: () => [Frame, Frame]; scroll: () => number; moved: (path: string) => void };

const PLACE_AFTER_MS = [0, 400, 1200];

const originOf = (frame: Frame) => (frame?.src ? new URL(frame.src).origin : null);

const say = (frame: Frame, message: object) => {
  const origin = originOf(frame);
  origin && frame?.contentWindow?.postMessage(message, origin);
};

export function frameSync({ frames, scroll, moved }: Ports) {
  const twinOf = (source: MessageEventSource | null): Frame => {
    const [left, right] = frames();
    if (source === null) {
      return undefined;
    }

    return source === left?.contentWindow ? right : source === right?.contentWindow ? left : undefined;
  };

  function follow(frame: Frame) {
    say(frame, { type: SCROLL_SYNC });
    const y = scroll();
    y > 0 && PLACE_AFTER_MS.forEach((wait) => setTimeout(() => say(frame, { type: SCROLL_TO, y }), wait));
  }

  function heard({ source, data }: MessageEvent) {
    if (!data) {
      return;
    }
    if (data.type === BRIDGE_READY) {
      follow(frames().find((frame) => frame && frame.contentWindow === source));
    }
    const twin = twinOf(source);
    if (!twin) {
      return;
    }
    if (data.type === LOCATION) {
      moved(data.path);
    }
    if (data.type === SCROLL_AT) {
      say(twin, { type: SCROLL_TO, y: data.y, ratio: data.ratio });
    }
  }

  const scrollBoth = (y: number) => frames().forEach((frame) => say(frame, { type: SCROLL_TO, y }));

  return { heard, scrollBoth };
}
