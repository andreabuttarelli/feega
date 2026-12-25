export type Raster = { width: number; height: number; data: Uint8ClampedArray };

export type PixelDiff = { overlay: Raster; changed: number; share: number };

const TOLERANCE = 8;
const CHANNELS = 4;
const FADE = 0.35;
const MARK_RED = 255;
const MARK_GREEN = 0;
const MARK_BLUE = 64;
const MARK_ALPHA = 255;
const FADED_ALPHA = Math.round(255 * FADE);

const wordsOf = (picture: Raster): Uint32Array => {
  const { data } = picture;
  if (data.byteOffset % CHANNELS === 0) {
    return new Uint32Array(data.buffer, data.byteOffset, data.length / CHANNELS);
  }

  return new Uint32Array(data.slice().buffer);
};

export function diffPixels(before: Raster, after: Raster): PixelDiff {
  const width = Math.max(before.width, after.width);
  const height = Math.max(before.height, after.height);
  const sharedWidth = Math.min(before.width, after.width);
  const sharedHeight = Math.min(before.height, after.height);
  const out = new Uint8ClampedArray(width * height * CHANNELS);
  const was = before.data;
  const now = after.data;
  const wasWords = wordsOf(before);
  const nowWords = wordsOf(after);
  let changed = 0;

  for (let y = 0; y < height; y++) {
    const inside = y < sharedHeight;
    let at = y * width * CHANNELS;
    let fromBefore = y * before.width;
    let fromAfter = y * after.width;

    for (let x = 0; x < width; x++, at += CHANNELS, fromBefore++, fromAfter++) {
      if (!inside || x >= sharedWidth) {
        changed++;
        out[at] = MARK_RED;
        out[at + 1] = MARK_GREEN;
        out[at + 2] = MARK_BLUE;
        out[at + 3] = MARK_ALPHA;
        continue;
      }

      const b = fromBefore * CHANNELS;
      const a = fromAfter * CHANNELS;
      const same =
        wasWords[fromBefore] === nowWords[fromAfter] ||
        (Math.abs(was[b] - now[a]) <= TOLERANCE &&
          Math.abs(was[b + 1] - now[a + 1]) <= TOLERANCE &&
          Math.abs(was[b + 2] - now[a + 2]) <= TOLERANCE &&
          Math.abs(was[b + 3] - now[a + 3]) <= TOLERANCE);

      if (!same) {
        changed++;
        out[at] = MARK_RED;
        out[at + 1] = MARK_GREEN;
        out[at + 2] = MARK_BLUE;
        out[at + 3] = MARK_ALPHA;
        continue;
      }

      out[at] = now[a];
      out[at + 1] = now[a + 1];
      out[at + 2] = now[a + 2];
      out[at + 3] = FADED_ALPHA;
    }
  }

  return { overlay: { width, height, data: out }, changed, share: width * height === 0 ? 0 : changed / (width * height) };
}
