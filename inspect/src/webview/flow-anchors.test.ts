import { describe, expect, it } from 'vitest';
import { LinkKind } from '../host/route-links';
import { anchorOf } from './flow-anchors';
import type { SnapAnchor } from './canvas-snaps';

const FILE = 'src/routes/+page.svelte';
const box = (src: string, tag = 'a'): SnapAnchor => ({ src, tag, x: 10, y: 20, w: 80, h: 24 });
const link = (line: number, kind = LinkKind.Attribute, col = 99, path = '/wiki') => ({ file: FILE, line, col, kind, path });
const href = (path: string, y = 20): SnapAnchor => ({ src: 'src/Breadcrumb.svelte:9:3', tag: 'a', x: 10, y, w: 80, h: 24, href: path });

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

  it('finds the element of another component that links to the same path', () => {
    const found = href('/wiki');

    expect(anchorOf(link(4), [href('/other'), found])).toBe(found);
  });

  it('takes the topmost of several elements linking to the path', () => {
    const top = href('/wiki', 10);

    expect(anchorOf(link(4), [href('/wiki', 900), top])).toBe(top);
  });

  it('matches a path with a trailing slash, a locale prefix or the site origin dropped', () => {
    const found = href('/it/wiki/');

    expect(anchorOf(link(4), [found])).toBe(found);
  });

  it('matches the home page behind a locale prefix', () => {
    const found = href('/it');

    expect(anchorOf(link(4, LinkKind.Attribute, 99, '/'), [found])).toBe(found);
  });

  it('prefers the element of the source file over one that links to the same path', () => {
    const own = box(`${FILE}:4:3`);

    expect(anchorOf(link(4), [href('/wiki', 1), own])).toBe(own);
  });

  it('does not match a path that only starts the same', () => {
    expect(anchorOf(link(4), [href('/wiki-extra')])).toBeNull();
  });

  it('leaves a navigation call without an element even when an element links to its path', () => {
    expect(anchorOf(link(4, LinkKind.Call), [href('/wiki')])).toBeNull();
  });
});
