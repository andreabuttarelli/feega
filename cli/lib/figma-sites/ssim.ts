export type Luma = { width: number; height: number; pixels: Uint8Array };

const WHITE = 255;
const WINDOW = 8;
const STRIDE = 4;
const C1 = (0.01 * WHITE) ** 2;
const C2 = (0.03 * WHITE) ** 2;
const AREA = WINDOW * WINDOW;

function padded(image: Luma, width: number, height: number): Uint8Array {
  if (image.width === width && image.height === height) {
    return image.pixels;
  }

  const out = new Uint8Array(width * height).fill(WHITE);
  const rows = Math.min(image.height, height);
  const columns = Math.min(image.width, width);
  for (let y = 0; y < rows; y++) {
    out.set(image.pixels.subarray(y * image.width, y * image.width + columns), y * width);
  }

  return out;
}

function windowSsim(a: Uint8Array, b: Uint8Array, width: number, left: number, top: number): number {
  let sumA = 0;
  let sumB = 0;
  let sumAA = 0;
  let sumBB = 0;
  let sumAB = 0;
  for (let y = top; y < top + WINDOW; y++) {
    const row = y * width;
    for (let x = left; x < left + WINDOW; x++) {
      const pa = a[row + x];
      const pb = b[row + x];
      sumA += pa;
      sumB += pb;
      sumAA += pa * pa;
      sumBB += pb * pb;
      sumAB += pa * pb;
    }
  }

  const meanA = sumA / AREA;
  const meanB = sumB / AREA;
  const varA = sumAA / AREA - meanA * meanA;
  const varB = sumBB / AREA - meanB * meanB;
  const covariance = sumAB / AREA - meanA * meanB;

  return ((2 * meanA * meanB + C1) * (2 * covariance + C2)) / ((meanA * meanA + meanB * meanB + C1) * (varA + varB + C2));
}

export function ssimOf(first: Luma, second: Luma): number {
  const width = Math.max(first.width, second.width);
  const height = Math.max(first.height, second.height);
  const a = padded(first, width, height);
  const b = padded(second, width, height);

  let total = 0;
  let windows = 0;
  for (let top = 0; top + WINDOW <= height; top += STRIDE) {
    for (let left = 0; left + WINDOW <= width; left += STRIDE) {
      total += windowSsim(a, b, width, left, top);
      windows++;
    }
  }

  return windows ? total / windows : 1;
}
