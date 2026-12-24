const PNG_PREFIX = 'data:image/png;base64,';
const DIFF_THRESHOLD = 24;
const PAD_PX = 90;
const MIN_WIDTH_SHARE = 0.7;
const MIN_ASPECT = 0.55;

export type Framed = { before: string; after: string };

type Box = { x: number; y: number; w: number; h: number };

const load = (png: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('picture did not load'));
    image.src = `${PNG_PREFIX}${png}`;
  });

const canvasOf = (image: HTMLImageElement, w: number, h: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d', { willReadFrequently: true })!.drawImage(image, 0, 0);

  return canvas;
};

const pixels = (canvas: HTMLCanvasElement) => canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, canvas.width, canvas.height).data;

export function changedBox(a: Uint8ClampedArray, b: Uint8ClampedArray, w: number, h: number): Box | null {
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const at = (y * w + x) * 4;
      const gap = Math.abs(a[at] - b[at]) + Math.abs(a[at + 1] - b[at + 1]) + Math.abs(a[at + 2] - b[at + 2]);
      if (gap < DIFF_THRESHOLD) {
        continue;
      }
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }

  return maxX < 0 ? null : { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

export function roomAround(box: Box, w: number, h: number): Box {
  const width = Math.min(w, Math.max(box.w + PAD_PX * 2, Math.round(w * MIN_WIDTH_SHARE)));
  const height = Math.min(h, Math.max(box.h + PAD_PX * 2, Math.round(width * MIN_ASPECT)));
  const x = Math.min(Math.max(box.x + box.w / 2 - width / 2, 0), w - width);
  const y = Math.min(Math.max(box.y + box.h / 2 - height / 2, 0), h - height);

  return { x: Math.round(x), y: Math.round(y), w: width, h: height };
}

const cut = (canvas: HTMLCanvasElement, area: Box): string => {
  const out = document.createElement('canvas');
  out.width = area.w;
  out.height = area.h;
  out.getContext('2d')!.drawImage(canvas, area.x, area.y, area.w, area.h, 0, 0, area.w, area.h);

  return out.toDataURL('image/png');
};

export async function cropChange(before: string, after: string): Promise<Framed | null> {
  const [one, two] = await Promise.all([load(before), load(after)]);
  const w = Math.min(one.naturalWidth, two.naturalWidth);
  const h = Math.min(one.naturalHeight, two.naturalHeight);
  const a = canvasOf(one, w, h);
  const b = canvasOf(two, w, h);
  const box = changedBox(pixels(a), pixels(b), w, h);
  if (!box) {
    return null;
  }
  const area = roomAround(box, w, h);

  return { before: cut(a, area), after: cut(b, area) };
}
