import { fullShotOf } from '../canvas-shot';
import type { Raster } from '../pixel-diff';

const SHOT_SCALE = 1;
const SHOT_MAX_HEIGHT = 6000;

export type RasterRead = { raster: Raster } | { reason: string };

export async function rasterOfPicture(src: string): Promise<Raster> {
  const image = new Image();
  image.src = src;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d')!;
  context.drawImage(image, 0, 0);

  return { width: canvas.width, height: canvas.height, data: context.getImageData(0, 0, canvas.width, canvas.height).data };
}

export async function rasterOfFrame(frame: HTMLIFrameElement): Promise<RasterRead> {
  const shot = await fullShotOf(frame, { scale: SHOT_SCALE, maxHeight: SHOT_MAX_HEIGHT });

  return 'snap' in shot ? { raster: await rasterOfPicture(shot.snap.url) } : { reason: shot.reason };
}

const CHANNELS = 4;
const ALPHA = 3;
const MARKED = 255;

export function firstChangedRow({ width, data }: Raster): number | null {
  for (let at = ALPHA; at < data.length; at += CHANNELS) {
    if (data[at] === MARKED) {
      return Math.floor(at / CHANNELS / width);
    }
  }

  return null;
}
