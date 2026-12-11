import { describe, expect, it } from 'vitest';
import { LinkKind } from '../host/route-links';
import { anchorOf } from './flow-anchors';
import type { SnapAnchor } from './canvas-snaps';

const FILE = 'src/routes/+page.svelte';
const box = (src: string, tag = 'a'): SnapAnchor => ({ src, tag, x: 10, y: 20, w: 80, h: 24 });
const link = (line: number, kind = LinkKind.Attribute, col = 99) => ({ file: FILE, line, col, kind });

describe('anchorOf', () => {
  it('finds the element that starts on the line of the link', () => {
    const found = box(`${FILE}:4:3`);

    expect(anchorOf(link(4), [box(`${FILE}:2:3`), found])).toBe(found);
  });

  it('finds the element whose tag opened a few lines above the attribute', () => {
    const found = box(`${FILE}:4:3`);

    expect(anchorOf(link(6), [found])).toBe(found);
  });

  it('takes the last element on the line when several start there', () => {
    const second = box(`${FILE}:4:30`);

    expect(anchorOf(link(4), [box(`${FILE}:4:3`), second])).toBe(second);
  });

  it('does not take an element that starts after the link on the same line', () => {
    const first = box(`${FILE}:4:3`);

    expect(anchorOf(link(4, LinkKind.Attribute, 20), [first, box(`${FILE}:4:30`)])).toBe(first);
  });

  it('does not take an element below the link', () => {
    expect(anchorOf(link(4), [box(`${FILE}:9:3`)])).toBeNull();
  });

  it('does not reach for an element far above the link', () => {
    expect(anchorOf(link(60), [box(`${FILE}:4:3`)])).toBeNull();
  });

  it('ignores an element of another file', () => {
    expect(anchorOf(link(4), [box('src/Other.svelte:4:3')])).toBeNull();
  });

  it('leaves a navigation call without an element', () => {
    expect(anchorOf(link(4, LinkKind.Call), [box(`${FILE}:4:3`)])).toBeNull();
  });

  it('ignores an element with no size', () => {
    expect(anchorOf(link(4), [{ ...box(`${FILE}:4:3`), w: 0 }])).toBeNull();
  });
});
