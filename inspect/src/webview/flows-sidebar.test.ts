import { describe, expect, it } from 'vitest';
import { FocusKind, landingOf } from './flows-focus';
import { focusOfItem, sidebarItems, ItemKind } from './flows-sidebar';
import type { CanvasFrame } from './canvas-layout';
import { Size } from './sizes';

const page = (route: string) => ({ route, dynamic: false, current: false, examples: [] }) as never;
const flow = (slug: string, name: string) => ({ flow: { slug, name } }) as never;

describe('sidebarItems', () => {
  it('lists the flows first, then the pages, each group under its header', () => {
    const items = sidebarItems([flow('signup', 'Sign up')], [page('/'), page('/pricing')]);

    expect(items.map((i) => [i.kind, i.label])).toEqual([
      [ItemKind.Header, 'Flows'],
      [ItemKind.Flow, 'Sign up'],
      [ItemKind.Header, 'Pages'],
      [ItemKind.Page, '/'],
      [ItemKind.Page, '/pricing']
    ]);
  });

  it('leaves out the header of a group with nothing in it', () => {
    expect(sidebarItems([], [page('/')]).map((i) => i.kind)).toEqual([ItemKind.Header, ItemKind.Page]);
    expect(sidebarItems([flow('a', 'A')], []).map((i) => i.kind)).toEqual([ItemKind.Header, ItemKind.Flow]);
  });
});

describe('focusOfItem', () => {
  const frames: CanvasFrame[] = [{ key: `/pricing::${Size.Desktop}`, route: '/pricing', size: Size.Desktop, dynamic: false, target: '/pricing', x: 2000, y: 0, width: 1280, height: 800, pageHeight: 800 }];

  it('focuses the desktop frame of a page', () => {
    const focus = focusOfItem(sidebarItems([], [page('/pricing')])[1]);

    expect(focus).toEqual({ kind: FocusKind.Card, key: `/pricing::${Size.Desktop}` });
    expect(landingOf(focus!, { frames, recorded: [], edges: [] })?.bounds).toEqual({ x: 2000, y: 0, width: 1280, height: 800 });
  });

  it('focuses the steps of a flow', () => {
    expect(focusOfItem(sidebarItems([flow('signup', 'Sign up')], [])[1])).toEqual({ kind: FocusKind.Flow, slug: 'signup' });
  });

  it('focuses nothing for a header', () => {
    expect(focusOfItem(sidebarItems([], [page('/')])[0])).toBeNull();
  });
});
