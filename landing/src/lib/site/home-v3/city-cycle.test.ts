import { describe, expect, it } from 'vitest';
import { buildSkyline, cityCycleCell } from './city-cycle';

const bandRgb = (phase: number, yStart: number, yEnd: number): [number, number, number] => {
  const skyline = buildSkyline({ cols: 90, rows: 60 });
  const cell = cityCycleCell(skyline, phase);
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let count = 0;

  for (let y = yStart; y < yEnd; y++) {
    for (let x = 0; x < 90; x++) {
      const [r, g, b] = cell(x, y);
      rSum += r;
      gSum += g;
      bSum += b;
      count += 1;
    }
  }

  return [rSum / count, gSum / count, bSum / count];
};

const bandLuma = (phase: number, yStart: number, yEnd: number): number => {
  const [r, g, b] = bandRgb(phase, yStart, yEnd);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

describe('cityCycleCell day-night loop', () => {
  it('transitions smoothly across midnight, dawn, noon, and sunset', () => {
    const night = bandLuma(0.0, 14, 38);
    const dawn = bandLuma(0.26, 14, 38);
    const noon = bandLuma(0.5, 14, 38);
    const sunset = bandLuma(0.72, 14, 38);

    expect(noon).toBeGreaterThan(night * 2.5);
    expect(dawn).toBeGreaterThan(night);
    expect(sunset).toBeGreaterThan(night);
    expect(noon).toBeGreaterThan(sunset);
  });

  it('fades the upper sky to black at night and shifts it to blue at noon', () => {
    expect(bandLuma(0.0, 0, 4)).toBeLessThan(6);
    expect(bandLuma(0.72, 0, 4)).toBeLessThan(6);

    const [r, g, b] = bandRgb(0.5, 0, 6);
    expect(b).toBeGreaterThan(45);
    expect(b).toBeGreaterThan(r * 3);
    expect(b).toBeGreaterThan(g * 1.8);
  });
});
