import { CACHE_MAX, DRAW_TIMEOUT_MS, MAX_SOURCE_CHARS, mermaidConfig, withDrawingCss } from './diagram-config';
import { cleanSvg } from './diagram-svg';

export type Drawn = { svg: string } | { error: string };

type Engine = (typeof import('mermaid'))['default'];

const TOO_LONG = `The diagram is longer than ${MAX_SOURCE_CHARS} characters.`;
const TIMED_OUT = `The diagram took longer than ${DRAW_TIMEOUT_MS / 1000} s to draw.`;
const UNSAFE = 'The diagram drew nothing safe to show.';
const FIRST_LINE = /^[^\n]*/;

let engine: Promise<Engine> | null = null;
let queue: Promise<unknown> = Promise.resolve();
let counter = 0;

const cache = new Map<string, Drawn>();
const pending = new Map<string, Promise<Drawn>>();

const loaded = (): Promise<Engine> => {
  engine ??= import('mermaid').then(({ default: mermaid }) => (mermaid.initialize(mermaidConfig()), mermaid));

  return engine;
};

const lineOf = (reason: unknown): string => {
  const { shortMessage, message } = reason as { shortMessage?: string; message?: string };

  return (shortMessage ?? message ?? String(reason)).match(FIRST_LINE)![0].slice(0, 300);
};

const timeout = (): Promise<never> => new Promise((_, reject) => setTimeout(() => reject(new Error(TIMED_OUT)), DRAW_TIMEOUT_MS));

async function render(source: string): Promise<Drawn> {
  try {
    const mermaid = await loaded();
    const { svg } = await Promise.race([mermaid.render(`feega-diagram-${counter++}`, source), timeout()]);
    const clean = cleanSvg(svg);

    return clean ? { svg: withDrawingCss(clean) } : { error: UNSAFE };
  } catch (reason) {
    return { error: lineOf(reason) };
  }
}

const remember = (source: string, drawn: Drawn) => {
  if (cache.size >= CACHE_MAX) {
    cache.delete(cache.keys().next().value!);
  }
  cache.set(source, drawn);
};

export const drawnBefore = (source: string): Drawn | undefined => cache.get(source);

export function draw(source: string): Promise<Drawn> {
  if (source.length > MAX_SOURCE_CHARS) {
    return Promise.resolve({ error: TOO_LONG });
  }
  const known = cache.get(source);
  if (known) {
    return Promise.resolve(known);
  }
  const waiting = pending.get(source);
  if (waiting) {
    return waiting;
  }
  const next = queue.then(async () => {
    const drawn = await render(source);
    remember(source, drawn);
    pending.delete(source);

    return drawn;
  });
  pending.set(source, next);
  queue = next;

  return next;
}
