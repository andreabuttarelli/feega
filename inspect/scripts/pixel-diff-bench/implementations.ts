import { diffPixels, type PixelDiff, type Raster } from '../../src/webview/pixel-diff';
import { diffPixels as firstVersion } from '../../src/webview/pixel-diff.reference';
import { pixelDiffer, type DiffWorker } from '../../src/webview/pixel-differ';

declare const WORKER_SOURCE: string;

export type Implementation = {
  name: string;
  setup?: () => Promise<void>;
  run: (before: Raster, after: Raster) => Promise<PixelDiff | null>;
};

const blobWorker = (): DiffWorker => new Worker(URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' }))) as unknown as DiffWorker;

const offThread = pixelDiffer({ worker: blobWorker, inline: diffPixels });

export const IMPLEMENTATIONS: Implementation[] = [
  { name: 'first version, main thread', run: async (before, after) => firstVersion(before, after) },
  { name: 'typed arrays, main thread', run: async (before, after) => diffPixels(before, after) },
  { name: 'typed arrays, worker', setup: async () => void (await offThread(tiny(), tiny())), run: offThread }
];

const tiny = (): Raster => ({ width: 1, height: 1, data: new Uint8ClampedArray(4) });
