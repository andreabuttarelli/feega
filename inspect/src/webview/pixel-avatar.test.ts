import { describe, expect, it } from 'vitest';
import { AVATAR_PALETTE, AVATAR_SIZE, avatarOf, avatarSvg, randomSeed } from './pixel-avatar';

describe('pixel avatars', () => {
  it('gives the same avatar for the same seed', () => {
    expect(avatarSvg('mia')).toBe(avatarSvg('mia'));
    expect(avatarOf('mia')).toEqual(avatarOf('mia'));
  });

  it('gives different avatars for different seeds', () => {
    const seeds = ['mia', 'omar', 'lea', 'zed', 'kai', 'ada'];

    expect(new Set(seeds.map(avatarSvg)).size).toBe(seeds.length);
  });

  it('is mirrored left to right', () => {
    const cells = avatarOf('omar');
    const colorAt = (x: number, y: number) => cells.find((cell) => cell.x === x && cell.y === y)?.color ?? null;

    for (let y = 0; y < AVATAR_SIZE; y++) {
      for (let x = 0; x < AVATAR_SIZE / 2; x++) {
        expect(colorAt(x, y)).toBe(colorAt(AVATAR_SIZE - 1 - x, y));
      }
    }
  });

  it('uses only the palette colours, whatever the seed', () => {
    const palette = new Set(AVATAR_PALETTE.map((color) => color.toLowerCase()));

    for (let n = 0; n < 200; n++) {
      const used = [...avatarSvg(`seed-${n}`).matchAll(/fill="(#[0-9a-fA-F]{3,6})"/g)].map((match) => match[1].toLowerCase());
      expect(used.length).toBeGreaterThan(0);
      used.forEach((color) => expect(palette.has(color)).toBe(true));
    }
  });

  it('has no purple in the palette', () => {
    AVATAR_PALETTE.forEach((color) => {
      const [r, g, b] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
      expect(r > g + 40 && b > g + 40).toBe(false);
    });
  });

  it('draws crisp rects', () => {
    expect(avatarSvg('mia')).toContain('shape-rendering="crispEdges"');
    expect(avatarSvg('mia')).toContain('<rect');
  });

  it('makes a new seed each time', () => {
    expect(randomSeed()).not.toBe(randomSeed());
  });
});
