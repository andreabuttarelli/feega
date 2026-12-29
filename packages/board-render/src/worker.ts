import stylesheet from 'tailwindcss/index.css';
import { Say, type FromWorker, type ToWorker } from './protocol';
import { renderFrame, type Tools } from './render-frame';

const scope = self as unknown as { postMessage: (message: FromWorker) => void; onmessage: ((event: MessageEvent<ToWorker>) => void) | null; location: { href: string } };

const waiting = new Map<number, (text: string | null) => void>();
let asked = 0;

const read = (path: string): Promise<string | null> =>
  new Promise((answer) => {
    waiting.set(++asked, answer);
    scope.postMessage({ say: Say.Read, ask: asked, path });
  });

const runtimes = new Map<string, Promise<string>>();

const tools: Tools = {
  typescript: async () => (await import('typescript')).default,
  svelte: async () => (await import('svelte/compiler')).compile,
  tailwind: async () => ({ compile: (await import('tailwindcss')).compile as never, stylesheet }),
  runtime: (kind) => {
    const known = runtimes.get(kind) ?? fetch(new URL(`runtime-${kind}.js`, scope.location.href)).then((response) => response.text());
    runtimes.set(kind, known);

    return known;
  }
};

scope.onmessage = async ({ data }) => {
  if (data.say === Say.File) {
    waiting.get(data.ask)?.(data.text);
    waiting.delete(data.ask);
    return;
  }

  scope.postMessage({ say: Say.Done, id: data.id, result: await renderFrame(data.file, read, tools) });
};
