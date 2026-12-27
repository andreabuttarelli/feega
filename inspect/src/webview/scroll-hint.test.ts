import { describe, expect, it } from 'vitest';
import { Edge, edgesHidden } from './scroll-hint';

describe('scroll hint', () => {
  it('says nothing when the table fits', () => {
    expect(edgesHidden(0, 330, 330)).toEqual([]);
  });

  it('hints the end when more is to the right', () => {
    expect(edgesHidden(0, 330, 356)).toEqual([Edge.End]);
  });

  it('hints both sides in the middle and only the start at the end', () => {
    expect(edgesHidden(10, 100, 300)).toEqual([Edge.Start, Edge.End]);
    expect(edgesHidden(26, 330, 356)).toEqual([Edge.Start]);
  });
});
