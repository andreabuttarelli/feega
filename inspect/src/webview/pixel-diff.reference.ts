export type Raster = { width: number; height: number; data: Uint8ClampedArray };

export type PixelDiff = { overlay: Raster; changed: number; share: number };

const TOLERANCE = 8;
const CHANNELS = 4;
const FADE = 0.35;
const MARK = [255, 0, 64, 255];

const pixelAt = (picture: Raster, x: number, y: number): number[] | null => {
  if (x >= picture.width || y >= picture.height) {
    return null;
  }

  const at = (y * picture.width + x) * CHANNELS;

  return [...picture.data.slice(at, at + CHANNELS)];
};

const differs = (a: number[] | null, b: number[] | null): boolean => !a || !b || a.some((value, channel) => Math.abs(value - b[channel]) > TOLERANCE);

export function diffPixels(before: Raster, after: Raster): PixelDiff {
  const width = Math.max(before.width, after.width);
  const height = Math.max(before.height, after.height);
  const data = new Uint8ClampedArray(width * height * CHANNELS);
  let changed = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const was = pixelAt(before, x, y);
      const now = pixelAt(after, x, y);
      const at = (y * width + x) * CHANNELS;
      if (differs(was, now)) {
        changed++;
        data.set(MARK, at);
        continue;
      }

      const [r, g, b] = now ?? [0, 0, 0];
      data.set([r, g, b, Math.round(255 * FADE)], at);
    }
  }

  return { overlay: { width, height, data }, changed, share: width * height === 0 ? 0 : changed / (width * height) };
}
