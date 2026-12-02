import { describe, expect, it } from 'vitest';
import { Edge, edgesOf, stepTo, dragged } from './tab-scroll';

const view = (scrollLeft: number, clientWidth = 200, scrollWidth = 500) => ({ scrollLeft, clientWidth, scrollWidth });

describe('edgesOf', () => {
  it('shows no chevron when the tabs fit', () => {
    expect(edgesOf(view(0, 300, 300))).toEqual({ [Edge.Start]: false, [Edge.End]: false });
  });

  it('shows only the end chevron at the start', () => {
    expect(edgesOf(view(0))).toEqual({ [Edge.Start]: false, [Edge.End]: true });
  });

  it('shows both chevrons in the middle', () => {
    expect(edgesOf(view(100))).toEqual({ [Edge.Start]: true, [Edge.End]: true });
  });

  it('shows only the start chevron at the end', () => {
    expect(edgesOf(view(300))).toEqual({ [Edge.Start]: true, [Edge.End]: false });
  });

  it('ignores sub-pixel rounding at the end', () => {
    expect(edgesOf(view(299.6))[Edge.End]).toBe(false);
  });
});

describe('stepTo', () => {
  const tabs = [{ left: 0, right: 80 }, { left: 82, right: 170 }, { left: 172, right: 260 }, { left: 262, right: 400 }];

  it('reveals the next tab cut off at the end', () => {
    expect(stepTo(tabs, 0, 200, Edge.End)).toBe(60);
  });

  it('reveals the previous tab cut off at the start', () => {
    expect(stepTo(tabs, 100, 200, Edge.Start)).toBe(82);
  });

  it('stays put when there is nothing further', () => {
    expect(stepTo(tabs, 200, 200, Edge.End)).toBe(200);
  });
});

describe('dragged', () => {
  it('is not a drag under the threshold', () => {
    expect(dragged(0, 3)).toBe(false);
  });

  it('is a drag past the threshold in either direction', () => {
    expect(dragged(0, -8)).toBe(true);
    expect(dragged(10, 20)).toBe(true);
  });
});
