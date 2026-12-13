export const NEAR_DELTA = 2;

const BYTE = 255;
const OKLAB_SCALE = 100;
const HEX_BODY = 6;

type Lab = { l: number; a: number; b: number; alpha: number };

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

function labOf(hex: string): Lab {
  const channel = (i: number) => toLinear(parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / BYTE);
  const [r, g, b] = [channel(0), channel(1), channel(2)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const alpha = hex.length > HEX_BODY + 1 ? parseInt(hex.slice(HEX_BODY + 1, HEX_BODY + 3), 16) / BYTE : 1;

  return {
    l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    alpha
  };
}

export function distance(first: string, second: string): { delta: number; alpha: number } {
  const [x, y] = [labOf(first), labOf(second)];

  return { delta: Math.hypot(x.l - y.l, x.a - y.a, x.b - y.b) * OKLAB_SCALE, alpha: Math.abs(x.alpha - y.alpha) };
}
