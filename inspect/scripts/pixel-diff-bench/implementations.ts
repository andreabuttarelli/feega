import { diffPixels, type PixelDiff, type Raster } from '../../src/webview/pixel-diff';
import { diffPixels as wordsVersion } from './words-diff';
import { diffPixels as firstVersion } from '../../src/webview/pixel-diff.reference';
import { pixelDiffer, type DiffReply, type DiffWorker } from '../../src/webview/pixel-differ';

declare const WORKER_SOURCE: string;
declare const REFERENCE_WORKER_SOURCE: string;
declare const WORDS_WORKER_SOURCE: string;
declare const WASM_WORKER_SOURCES: Record<string, string>;

export type Timing = { copyIn: number; compute: number; copyOut: number };

export type Instance = {
  run: (before: Raster, after: Raster) => Promise<PixelDiff | null>;
  warm?: () => Promise<void>;
  timing?: () => Timing | null;
};

export type Implementation = { name: string; make: () => Instance };

const tiny = (): Raster => ({ width: 1, height: 1, data: new Uint8ClampedArray(4) });

const spawn = (source: string, onTiming: (timing: Timing) => void): (() => DiffWorker) => () => {
  const real = new Worker(URL.createObjectURL(new Blob([source], { type: 'text/javascript' })));
  const facade: DiffWorker = {
    postMessage: (message, transfer) => real.postMessage(message, transfer),
    onmessage: null,
    onerror: null
  };
  real.onmessage = (event: MessageEvent<DiffReply | { timing: Timing }>) => {
    if ('timing' in event.data) {
      onTiming(event.data.timing);
      return;
    }

    facade.onmessage?.({ data: event.data });
  };
  real.onerror = () => facade.onerror?.();

  return facade;
};

const inWorker = (source: string): (() => Instance) => () => {
  let last: Timing | null = null;
  const run = pixelDiffer({ worker: spawn(source, (timing) => (last = timing)), inline: diffPixels });

  return { run, warm: async () => void (await run(tiny(), tiny())), timing: () => last };
};

const onMainThread = (compute: (before: Raster, after: Raster) => PixelDiff): (() => Instance) => () => ({ run: async (before, after) => compute(before, after) });

const WASM_ROWS = [
  { key: 'rust', name: 'Rust, worker' },
  { key: 'rust-safe', name: 'Rust checked, worker' },
  { key: 'rust-simd', name: 'Rust SIMD, worker' },
  { key: 'rust-simd-safe', name: 'Rust SIMD checked, worker' },
  { key: 'blood-scalar', name: 'Blood, worker' },
  { key: 'blood-simd', name: 'Blood SIMD, worker' }
];

export const IMPLEMENTATIONS: Implementation[] = [
  { name: 'first version, main thread', make: onMainThread(firstVersion) },
  { name: 'first version, worker', make: inWorker(REFERENCE_WORKER_SOURCE) },
  { name: 'typed arrays, main thread', make: onMainThread(diffPixels) },
  { name: 'typed arrays, worker', make: inWorker(WORKER_SOURCE) },
  { name: 'typed arrays by word, main thread', make: onMainThread(wordsVersion) },
  { name: 'typed arrays by word, worker', make: inWorker(WORDS_WORKER_SOURCE) },
  ...WASM_ROWS.filter((row) => WASM_WORKER_SOURCES[row.key]).map((row) => ({ name: row.name, make: inWorker(WASM_WORKER_SOURCES[row.key]) }))
];
