import { describe, expect, it } from 'vitest';
import { Drawn, PICTURE_MAX_SIDE, drawnFrom, pictureOf, pictureScale } from './saved-picture';

describe('saved board pictures', () => {
  it('finds the picture of an item among the files of a project', () => {
    const files = ['.feega/boards/home/pictures/hero-card.0123456789ab.webp', '.feega/boards/home/pictures/hero.ba9876543210.webp', 'src/a.ts'];

    expect(pictureOf(files, 'home', 'hero')).toEqual({ path: files[1], stamp: 'ba9876543210' });
    expect(pictureOf(files, 'other', 'hero')).toBeNull();
  });

  it('prefers the live page, then the saved picture', () => {
    expect(drawnFrom({ live: true, picture: true })).toBe(Drawn.Live);
    expect(drawnFrom({ live: false, picture: true })).toBe(Drawn.Picture);
    expect(drawnFrom({ live: false, picture: false })).toBe(Drawn.Nothing);
  });

  it('keeps the long side of a picture within the cap', () => {
    expect(pictureScale(400, 300)).toBe(2);
    expect(pictureScale(3200, 900) * 3200).toBe(PICTURE_MAX_SIDE);
  });
});
