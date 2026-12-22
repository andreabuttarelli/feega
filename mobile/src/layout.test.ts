import { describe, expect, it } from 'vitest';
import { Column, LAYOUT, Nav, Size, layoutFor, sizeOf } from './layout';

describe('sizeOf', () => {
  it.each([
    [390, Size.Phone],
    [599, Size.Phone],
    [600, Size.Medium],
    [820, Size.Medium],
    [899, Size.Medium],
    [900, Size.Wide],
    [1180, Size.Wide]
  ])('a %i wide window is %s', (width, size) => {
    expect(sizeOf(width)).toBe(size);
  });
});

describe('LAYOUT', () => {
  it('puts chats beside their thread only on wide windows', () => {
    expect(LAYOUT[Size.Phone].twoPane).toBe(false);
    expect(LAYOUT[Size.Medium].twoPane).toBe(false);
    expect(LAYOUT[Size.Wide].twoPane).toBe(true);
  });

  it('drops the bottom tab bar for a sidebar only on wide windows', () => {
    expect(LAYOUT[Size.Phone].nav).toBe(Nav.Bottom);
    expect(LAYOUT[Size.Medium].nav).toBe(Nav.Bottom);
    expect(LAYOUT[Size.Wide].nav).toBe(Nav.Sidebar);
    expect(layoutFor(1180).nav).toBe(Nav.Sidebar);
    expect(layoutFor(820).nav).toBe(Nav.Bottom);
  });

  it('grows the project grid from one to three columns', () => {
    expect([Size.Phone, Size.Medium, Size.Wide].map((size) => LAYOUT[size].columns)).toEqual([1, 2, 3]);
  });
});

describe('layoutFor', () => {
  it('reads the live window width, so folding changes it', () => {
    expect(layoutFor(390).size).toBe(Size.Phone);
    expect(layoutFor(1180).size).toBe(Size.Wide);
  });

  it('keeps forms near 560 and lists near 720', () => {
    expect(Column.Form).toBe(560);
    expect(Column.List).toBe(720);
  });
});
