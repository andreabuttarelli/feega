import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { BANDS } from './score';
import { clampScore, GLYPHS, OG_HEIGHT, OG_WIDTH, renderOgPng } from './og-png';

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const chunks = (png: Buffer): { type: string; data: Buffer }[] => {
  const out: { type: string; data: Buffer }[] = [];

  for (let at = SIGNATURE.length; at < png.length; ) {
    const length = png.readUInt32BE(at);
    out.push({ type: png.toString('ascii', at + 4, at + 8), data: png.subarray(at + 8, at + 8 + length) });
    at += 12 + length;
  }

  return out;
};

describe('the og image', () => {
  const png = renderOgPng(73);

  it('is a png of the declared size', () => {
    expect(png.subarray(0, SIGNATURE.length).equals(SIGNATURE)).toBe(true);
    const header = chunks(png)[0];

    expect(header.type).toBe('IHDR');
    expect([header.data.readUInt32BE(0), header.data.readUInt32BE(4)]).toEqual([OG_WIDTH, OG_HEIGHT]);
    expect(chunks(png).at(-1)?.type).toBe('IEND');
  });

  it('inflates to exactly one row per scanline', () => {
    const idat = Buffer.concat(chunks(png).filter((c) => c.type === 'IDAT').map((c) => c.data));

    expect(inflateSync(idat).length).toBe(OG_HEIGHT * (1 + OG_WIDTH * 3));
  });

  it('differs by score and is stable for the same score', () => {
    expect(renderOgPng(73).equals(renderOgPng(73))).toBe(true);
    expect(renderOgPng(73).equals(renderOgPng(12))).toBe(false);
  });

  it('keeps the score inside 0 to 100', () => {
    expect(clampScore('250')).toBe(100);
    expect(clampScore('-4')).toBe(0);
    expect(clampScore('abc')).toBe(0);
    expect(clampScore(null)).toBe(0);
    expect(clampScore('72.6')).toBe(73);
  });

  it('has a glyph for every letter of every band label', () => {
    for (const band of BANDS) {
      for (const char of band.label.toUpperCase()) {
        expect(GLYPHS[char], `${band.label}: ${char}`).toBeDefined();
      }
    }
  });
});
