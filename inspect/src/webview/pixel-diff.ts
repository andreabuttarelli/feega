export type Raster = { width: number; height: number; data: Uint8ClampedArray };

export type PixelDiff = { overlay: Raster; changed: number; share: number };

const TOLERANCE = 8;
const CHANNELS = 4;
const FADE = 0.35;
const FADED_ALPHA = Math.round(255 * FADE);
const MARK_WORD = 0xff4000ff;
const COLOR_MASK = 0x00ffffff;
const ALPHA_SHIFT = 24;
const FADED_BITS = FADED_ALPHA << ALPHA_SHIFT;

const wordsOf = (picture: Raster): Uint32Array => {
  const { data } = picture;
  if (data.byteOffset % CHANNELS === 0) {
    return new Uint32Array(data.buffer, data.byteOffset, data.length / CHANNELS);
  }

  return new Uint32Array(data.slice().buffer);
};

const near = (was: Uint8ClampedArray, b: number, now: Uint8ClampedArray, a: number): boolean =>
  Math.abs(was[b] - now[a]) <= TOLERANCE &&
  Math.abs(was[b + 1] - now[a + 1]) <= TOLERANCE &&
  Math.abs(was[b + 2] - now[a + 2]) <= TOLERANCE &&
  Math.abs(was[b + 3] - now[a + 3]) <= TOLERANCE;

export function diffPixels(before: Raster, after: Raster): PixelDiff {
  const width = Math.max(before.width, after.width);
  const height = Math.max(before.height, after.height);
  const sharedWidth = Math.min(before.width, after.width);
  const sharedHeight = Math.min(before.height, after.height);
  const out = new Uint8ClampedArray(width * height * CHANNELS);
  const words = new Uint32Array(out.buffer);
  const was = before.data;
  const now = after.data;
  const wasWords = wordsOf(before);
  const nowWords = wordsOf(after);
  let changed = (height - sharedHeight) * width + sharedHeight * (width - sharedWidth);

  for (let y = 0; y < sharedHeight; y++) {
    const row = y * width;
    let fromBefore = y * before.width;
    let fromAfter = y * after.width;

    for (let x = 0; x < sharedWidth; x++, fromBefore++, fromAfter++) {
      const pixel = nowWords[fromAfter];
      if (wasWords[fromBefore] === pixel || near(was, fromBefore * CHANNELS, now, fromAfter * CHANNELS)) {
        words[row + x] = (pixel & COLOR_MASK) | FADED_BITS;
        continue;
      }

      changed++;
      words[row + x] = MARK_WORD;
    }

    words.fill(MARK_WORD, row + sharedWidth, row + width);
  }

  words.fill(MARK_WORD, sharedHeight * width);

  return { overlay: { width, height, data: out }, changed, share: width * height === 0 ? 0 : changed / (width * height) };
}
