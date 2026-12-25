import PixelDiffWorker from './pixel-diff.worker?worker&inline';
import { diffPixels } from './pixel-diff';
import { pixelDiffer, type DiffWorker } from './pixel-differ';

const spawn = (): DiffWorker | null => (typeof Worker === 'undefined' ? null : (new PixelDiffWorker() as unknown as DiffWorker));

export const diffOffThread = pixelDiffer({ worker: spawn, inline: diffPixels });
