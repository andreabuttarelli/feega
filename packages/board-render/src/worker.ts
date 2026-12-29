import stylesheet from 'tailwindcss/index.css';
import { Say, type FromWorker, type ToWorker } from './protocol';
import { renderFrame, type Runtime, type Tools } from './render-frame';

declare const __RUNTIMES__: Record<Runtime, string>;

const scope = self as unknown as { postMessage: (message: FromWorker) => void; onmessage: ((event: MessageEvent<ToWorker>) => void) | null };

const waiting = new Map<number, (text: string | null) => void>();
let asked = 0;

const read = (path: string): Promise<string | null> =>
  new Promise((answer) => {
    waiting.set(++asked, answer);
    scope.postMessage({ say: Say.Read, ask: asked, path });
  });

const tools: Tools = {
  typescript: async () => (await import('typescript')).default,
  svelte: async () => (await import('svelte/compiler')).compile,
  tailwind: async () => ({ compile: (await import('tailwindcss')).compile as never, stylesheet }),
  runtime: async (kind) => __RUNTIMES__[kind]
};

scope.onmessage = async ({ data }) => {
  if (data.say === Say.File) {
    waiting.get(data.ask)?.(data.text);
    waiting.delete(data.ask);
    return;
  }

  scope.postMessage({ say: Say.Done, result: await renderFrame(data.file, read, tools) });
};
