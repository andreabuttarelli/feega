import { describe, expect, it } from 'vitest';
import { PictureKind, Tint, initialOf, positionOf, tintOf } from './project-picture';

describe('project picture', () => {
  it('gives a project the same tint every time', () => {
    expect(tintOf('landing')).toBe(tintOf('landing'));
  });

  it('uses both brand tints across projects', () => {
    const tints = new Set(['landing', 'shop', 'docs', 'blog', 'app', 'studio', 'portfolio', 'menu'].map(tintOf));

    expect(tints).toEqual(new Set([Tint.Orange, Tint.Blue]));
  });

  it('takes the first letter of the name, upper case', () => {
    expect(initialOf('landing')).toBe('L');
    expect(initialOf('  été')).toBe('É');
  });

  it('falls back to a dot for an empty name', () => {
    expect(initialOf('   ')).toBe('•');
  });

  it('crops a page from the top and centres a board', () => {
    expect(positionOf(PictureKind.Page)).toBe('top');
    expect(positionOf(PictureKind.Board)).toBe('center');
  });
});
