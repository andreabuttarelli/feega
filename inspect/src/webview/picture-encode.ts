export const PICTURE_WIDTH = 960;
export const PICTURE_HEIGHT = 600;
export const PICTURE_BUDGET_BYTES = 150 * 1024;

const RATIO = PICTURE_WIDTH / PICTURE_HEIGHT;
const QUALITIES = [0.8, 0.65, 0.5, 0.35];
const GRID_COLUMNS = 16;
const GRID_ROWS = 10;
const LEVEL_SHIFT = 5;
const CHANNELS = 4;
const WEBP = 'image/webp';
const JPEG = 'image/jpeg';

export type PictureKind = 'page' | 'board';

export type Crop = { sx: number; sy: number; sw: number; sh: number };

export type EncodedPicture = { data: string; mime: string; kind: PictureKind; hash: string };

export const sharpEnough = (sourceWidth: number): boolean => sourceWidth >= PICTURE_WIDTH;

export function cropOf(width: number, height: number, kind: PictureKind): Crop {
  const sw = Math.min(width, height * RATIO);
  const sh = sw / RATIO;

  return kind === 'page' ? { sx: 0, sy: 0, sw, sh } : { sx: (width - sw) / 2, sy: (height - sh) / 2, sw, sh };
}

export function signatureOf(pixels: Uint8ClampedArray): string {
  const levels: number[] = [];
  for (let at = 0; at < pixels.length; at += CHANNELS) {
    levels.push(((pixels[at] + pixels[at + 1] + pixels[at + 2]) / 3) >> LEVEL_SHIFT);
  }

  return levels.join('');
}

function tinyPixels(canvas: HTMLCanvasElement): Uint8ClampedArray | null {
  const tiny = document.createElement('canvas');
  tiny.width = GRID_COLUMNS;
  tiny.height = GRID_ROWS;
  const context = tiny.getContext('2d');
  context?.drawImage(canvas, 0, 0, GRID_COLUMNS, GRID_ROWS);

  return context ? context.getImageData(0, 0, GRID_COLUMNS, GRID_ROWS).data : null;
}

const load = (url: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('picture not readable'));
    image.src = url;
  });

const blobOf = (canvas: HTMLCanvasElement, mime: string, quality: number) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, quality));

const base64Of = async (blob: Blob) => {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let text = '';
  bytes.forEach((byte) => (text += String.fromCharCode(byte)));

  return btoa(text);
};

export async function encodePicture(dataUrl: string, kind: PictureKind): Promise<EncodedPicture | null> {
  const image = await load(dataUrl);
  if (!sharpEnough(image.naturalWidth)) {
    return null;
  }
  const { sx, sy, sw, sh } = cropOf(image.naturalWidth, image.naturalHeight, kind);
  const canvas = document.createElement('canvas');
  canvas.width = PICTURE_WIDTH;
  canvas.height = PICTURE_HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) {
    return null;
  }

  context.drawImage(image, sx, sy, sw, sh, 0, 0, PICTURE_WIDTH, PICTURE_HEIGHT);
  const pixels = tinyPixels(canvas);
  const hash = pixels ? signatureOf(pixels) : '';

  for (const mime of [WEBP, JPEG]) {
    for (const quality of QUALITIES) {
      const blob = await blobOf(canvas, mime, quality);
      if (blob && blob.type === mime && blob.size <= PICTURE_BUDGET_BYTES) {
        return { data: await base64Of(blob), mime, kind, hash };
      }
    }
  }

  return null;
}
