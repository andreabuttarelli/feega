import { Signal } from '@feega/plugin-api/protocol';
import type { WorkerLike } from './worker-sandbox';

type Load = () => Promise<{ default: new () => Worker }>;

const clearsSelection = (message: unknown) => {
  const { signal, payload } = message as { signal?: Signal; payload?: { selection?: unknown } };

  return signal === Signal.Selection && payload?.selection === null;
};

export const laterWorker = (load: Load) => (): WorkerLike => {
  const waiting: unknown[] = [];
  let real: Worker | null = null;
  let closed = false;

  const start = async () => {
    const { default: Real } = await load();
    if (closed) {
      return;
    }
    real = new Real();
    real.onmessage = (event) => worker.onmessage?.(event);
    real.onerror = (event) => worker.onerror?.(event);
    waiting.splice(0).forEach((message) => real?.postMessage(message));
  };

  const worker: WorkerLike = {
    onmessage: null,
    onerror: null,
    terminate: () => {
      closed = true;
      real?.terminate();
    },
    postMessage: (message) => {
      if (real) {
        real.postMessage(message);
        return;
      }
      if (waiting.length === 0 && clearsSelection(message)) {
        return;
      }
      waiting.push(message);
      waiting.length === 1 && start().catch((error: Error) => worker.onerror?.({ message: error.message }));
    }
  };

  return worker;
};
