import type { PixelDiff, Raster } from './pixel-diff';

export type Plane = { width: number; height: number; buffer: ArrayBuffer };

export type DiffRequest = { id: number; before: Plane; after: Plane };

export type DiffReply = { ready: true } | { id: number; width: number; height: number; buffer: ArrayBuffer; changed: number; share: number };

export type DiffWorker = {
  postMessage: (message: DiffRequest, transfer: Transferable[]) => void;
  onmessage: ((event: { data: DiffReply }) => void) | null;
  onerror: (() => void) | null;
};

type Ports = {
  worker: () => DiffWorker | null;
  inline: (before: Raster, after: Raster) => PixelDiff;
};

const READY_TIMEOUT_MS = 3000;

const owned = (data: Uint8ClampedArray): ArrayBuffer => {
  const whole = data.byteOffset === 0 && data.buffer.byteLength === data.byteLength && data.buffer instanceof ArrayBuffer;

  return whole ? (data.buffer as ArrayBuffer) : (data.slice().buffer as ArrayBuffer);
};

const planeOf = (picture: Raster): Plane => ({ width: picture.width, height: picture.height, buffer: owned(picture.data) });

export function pixelDiffer({ worker: open, inline }: Ports): (before: Raster, after: Raster) => Promise<PixelDiff | null> {
  const waiting = new Map<number, (found: PixelDiff | null) => void>();
  let worker: DiffWorker | null = null;
  let started: Promise<DiffWorker | null> | undefined;
  let latest = 0;

  const giveUp = () => {
    worker = null;
    waiting.forEach((done) => done(null));
    waiting.clear();
  };

  const start = (): Promise<DiffWorker | null> => {
    let candidate: DiffWorker | null = null;
    try {
      candidate = open();
    } catch {
      return Promise.resolve(null);
    }
    if (!candidate) {
      return Promise.resolve(null);
    }

    const opened = candidate;

    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(null), READY_TIMEOUT_MS);
      opened.onerror = () => {
        clearTimeout(timer);
        giveUp();
        resolve(null);
      };
      opened.onmessage = ({ data }) => {
        if ('ready' in data) {
          clearTimeout(timer);
          worker = opened;
          resolve(opened);
          return;
        }

        const done = waiting.get(data.id);
        waiting.delete(data.id);
        done?.({ overlay: { width: data.width, height: data.height, data: new Uint8ClampedArray(data.buffer) }, changed: data.changed, share: data.share });
      };
    });
  };

  return async (before, after) => {
    started ??= start();
    const ready = worker ?? (await started);
    if (!ready || worker !== ready) {
      return inline(before, after);
    }

    waiting.forEach((done) => done(null));
    waiting.clear();
    const id = ++latest;
    const answer = new Promise<PixelDiff | null>((resolve) => waiting.set(id, resolve));
    const request = { id, before: planeOf(before), after: planeOf(after) };
    ready.postMessage(request, [request.before.buffer, request.after.buffer]);

    return answer;
  };
}
