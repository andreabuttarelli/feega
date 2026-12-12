import { describe, expect, it } from 'vitest';
import { AVATAR_GRID, AVATAR_PAD, AVATAR_PALETTE, avatarOf } from './pixel-avatar';

describe('pixel avatar', () => {
  it('draws the same face for the same seed', () => {
    expect(avatarOf('Claude Code')).toEqual(avatarOf('Claude Code'));
  });

  it('draws different faces for different seeds', () => {
    const seeds = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

    expect(new Set(seeds.map((seed) => JSON.stringify(avatarOf(seed)))).size).toBeGreaterThan(5);
  });

  it('is mirrored left to right', () => {
    avatarOf('mirror').cells.forEach((row) => expect(row).toEqual([...row].reverse()));
  });

  it('fills the grid and never draws an empty face', () => {
    ['', 'x', 'Codex', 'chat-1'].forEach((seed) => {
      const { cells } = avatarOf(seed);

      expect(cells).toHaveLength(AVATAR_GRID);
      expect(cells.every((row) => row.length === AVATAR_GRID)).toBe(true);
      expect(cells.flat().some(Boolean)).toBe(true);
    });
  });

  it('keeps padding around the grid of at least 15 percent of the size', () => {
    expect(AVATAR_PAD / (AVATAR_GRID + 2 * AVATAR_PAD)).toBeGreaterThanOrEqual(0.15 - 0.005);
  });

  it('only uses orange, electric blue and neutrals', () => {
    for (let i = 0; i < 50; i++) {
      const { color, background } = avatarOf(`seed-${i}`);

      expect(AVATAR_PALETTE.colors).toContain(color);
      expect(AVATAR_PALETTE.backgrounds).toContain(background);
    }
  });
});
