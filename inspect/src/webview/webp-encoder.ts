export type EncodeRequest = { id: number; bitmap: ImageBitmap };
export type EncodeReply = { id: number; url?: string; error?: boolean };

export type EncodeWorker = {
  postMessage: (message: EncodeRequest, transfer: Transferable[]) => void;
  onmessage: ((event: { data: EncodeReply }) => void) | null;
  onerror: (() => void) | null;
};

type Ports = {
  worker: () => EncodeWorker | null;
  decode: (png: string) => Promise<ImageBitmap>;
  fallback: (png: string) => Promise<string>;
};

export function webpEncoder({ worker: open, decode, fallback }: Ports): (png: string) => Promise<string> {
  const waiting = new Map<number, (url: string | undefined) => void>();
  let nextId = 0;
  let worker: EncodeWorker | null | undefined;

  const workerOnce = () => {
    if (worker !== undefined) {
      return worker;
    }
    worker = open();
    if (worker) {
      worker.onmessage = ({ data }) => {
        waiting.get(data.id)?.(data.url);
        waiting.delete(data.id);
      };
      worker.onerror = () => {
        waiting.forEach((done) => done(undefined));
        waiting.clear();
      };
    }

    return worker;
  };

  return async (png) => {
    const encoder = workerOnce();
    if (!encoder) {
      return fallback(png);
    }
    const bitmap = await decode(png).catch(() => null);
    if (!bitmap) {
      return png;
    }
    const id = ++nextId;
    const answer = new Promise<string | undefined>((resolve) => waiting.set(id, resolve));
    encoder.postMessage({ id, bitmap }, [bitmap]);

    return (await answer) ?? png;
  };
}
