import type { ReadFile } from './project';
import { Say, type FromWorker, type ToWorker } from './protocol';
import type { Rendered } from './render-frame';

export function browserFrames(workerUrl: string, read: ReadFile): (file: string) => Promise<Rendered> {
  let worker: Worker | null = null;
  const pending = new Map<number, (result: Rendered) => void>();
  let sent = 0;

  const start = (): Worker => {
    const started = new Worker(workerUrl, { type: 'module' });
    const tell = (message: ToWorker) => started.postMessage(message);
    started.onmessage = async ({ data }: MessageEvent<FromWorker>) => {
      if (data.say === Say.Read) {
        tell({ say: Say.File, ask: data.ask, text: await read(data.path).catch(() => null) });
        return;
      }
      pending.get(data.id)?.(data.result);
      pending.delete(data.id);
    };

    return started;
  };

  return (file) =>
    new Promise((done) => {
      worker ??= start();
      pending.set(++sent, done);
      worker.postMessage({ say: Say.Render, id: sent, file } satisfies ToWorker);
    });
}
