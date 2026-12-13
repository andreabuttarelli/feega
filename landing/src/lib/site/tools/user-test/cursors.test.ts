import { describe, expect, it } from 'vitest';
import { CURSORS, LOOP_MS, easeExpo, frameAt } from './cursors';

const BRAND = /^#(ff5100|ff7a33|2f6bff|8fb0ff|c9ccd3|8a8f99)$/i;

describe('the ai cursors', () => {
  it('has named cursors in brand colours only', () => {
    expect(CURSORS.map((c) => c.name)).toEqual(expect.arrayContaining(['Ada', 'Bo', 'Cleo']));
    expect(CURSORS.length).toBeLessThanOrEqual(5);
    for (const cursor of CURSORS) {
      expect(cursor.color).toMatch(BRAND);
    }
  });

  it('eases like an expo curve: slow start, fast middle, soft end', () => {
    expect(easeExpo(0)).toBe(0);
    expect(easeExpo(1)).toBe(1);
    expect(easeExpo(0.1)).toBeLessThan(0.05);
    expect(easeExpo(0.9)).toBeGreaterThan(0.95);
  });

  it('loops seamlessly: the end of the loop is the start', () => {
    for (const cursor of CURSORS) {
      const start = frameAt(cursor, 0, false);
      const end = frameAt(cursor, LOOP_MS, false);

      expect(end.x).toBeCloseTo(start.x, 5);
      expect(end.y).toBeCloseTo(start.y, 5);
    }
  });

  it('keeps every position inside the box', () => {
    for (const cursor of CURSORS) {
      for (let t = 0; t < LOOP_MS; t += 250) {
        const { x, y } = frameAt(cursor, t, false);

        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(1);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(1);
      }
    }
  });

  it('moves, clicks and shows a bubble somewhere in the loop', () => {
    const frames = CURSORS.flatMap((c) => Array.from({ length: 400 }, (_, i) => frameAt(c, (i * LOOP_MS) / 400, false)));

    expect(frames.some((f) => f.click !== null)).toBe(true);
    expect(frames.some((f) => f.bubble !== null)).toBe(true);
    expect(new Set(frames.map((f) => f.x)).size).toBeGreaterThan(10);
  });

  it('stands still with no click and no bubble under reduced motion', () => {
    for (const cursor of CURSORS) {
      const still = frameAt(cursor, 0, true);

      for (const t of [500, 2000, 7000]) {
        expect(frameAt(cursor, t, true)).toEqual(still);
      }
      expect(still.click).toBeNull();
      expect(still.bubble).toBeNull();
    }
  });
});
