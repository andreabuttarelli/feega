import { documentOf, inertMarkup } from './document';
import type { ReadFile } from './project';
import { Say, type FromWorker, type ToWorker } from './protocol';
import type { Rendered } from './render-frame';
import { runSandboxed, type Limits } from './sandbox';

export type Drawing = (file: string) => Promise<string | null>;

export type Ports = { compiler: () => Promise<string>; read: ReadFile; nonce: () => string; limits?: Limits & { compileMs: number; idleMs: number } };

const LIMITS = { compileMs: 30_000, ms: 4_000, chars: 1_000_000, idleMs: 30_000 };

export function browserFrames({ compiler, read, nonce, limits = LIMITS }: Ports): Drawing {
  let worker: Worker | null = null;
  let url: string | null = null;
  let idle: ReturnType<typeof setTimeout> | undefined;
  let queue: Promise<unknown> = Promise.resolve();

  const stop = () => {
    worker?.terminate();
    worker = null;
  };

  const start = async (): Promise<Worker> => {
    url ??= URL.createObjectURL(new Blob([await compiler()], { type: 'text/javascript' }));

    return new Worker(url);
  };

  async function compile(file: string): Promise<Rendered | null> {
    const running = (worker ??= await start());

    return new Promise((done) => {
      const finish = (result: Rendered | null) => {
        clearTimeout(timer);
        result ?? stop();
        done(result);
      };
      const timer = setTimeout(() => finish(null), limits.compileMs);
      running.onerror = () => finish(null);
      running.onmessage = async ({ data }: MessageEvent<FromWorker>) => {
        if (data.say === Say.Done) {
          finish(data.result);
          return;
        }
        running.postMessage({ say: Say.File, ask: data.ask, text: await read(data.path).catch(() => null) } satisfies ToWorker);
      };
      running.postMessage({ say: Say.Render, file } satisfies ToWorker);
    });
  }

  async function draw(file: string): Promise<string | null> {
    clearTimeout(idle);
    const compiled = await compile(file);
    idle = setTimeout(stop, limits.idleMs);
    if (!compiled?.ok) {
      return null;
    }
    const html = await runSandboxed(compiled.script, nonce(), limits);

    return html === null ? null : documentOf(compiled.styles, inertMarkup(html));
  }

  return (file) => {
    const drawn = queue.then(() => draw(file)).catch(() => null);
    queue = drawn;

    return drawn;
  };
}
