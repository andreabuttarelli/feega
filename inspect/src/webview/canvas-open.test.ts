import { describe, expect, it } from 'vitest';
import { CANVAS_COLUMNS, layoutCanvas } from './canvas-layout';
import { Act } from './branch-path';
import { openOf } from './canvas-open';
import { NodeKind } from './flow-tree';
import { PageStateChoice } from './page-states';
import { Size } from './sizes';
import { StateWay } from '../host/route-states';

const { frames } = layoutCanvas([{ route: '/about', dynamic: false }, { route: '/blog/[slug]', dynamic: true }], CANVAS_COLUMNS);

describe('openOf', () => {
  it.each([
    [0, '/about', Size.Desktop],
    [1, '/about', Size.Tablet],
    [2, '/about', Size.Phone]
  ])('frame %i opens %s at %s', (i, route, size) => {
    expect(openOf(frames[i])).toEqual({ route, size });
  });

  it('opens nothing for a dynamic route without examples', () => {
    expect(openOf(frames[3])).toBeNull();
  });

  it('opens the example a dynamic route shows', () => {
    const shown = layoutCanvas([{ route: '/blog/[slug]', dynamic: true, examples: [{ path: '/blog/hi', label: 'hi' }] }], CANVAS_COLUMNS).frames[1];

    expect(openOf(shown)).toEqual({ route: '/blog/hi', size: Size.Tablet });
  });

  it('carries the gestures that put a branch card back in its state', () => {
    const path = [{ src: 'a:1:1', nth: 0, act: Act.Hover }];
    const frame = { ...frames[0], variant: { key: '/about::branch:b1', route: '/about', kind: NodeKind.Branch, label: 'x', parent: '/about', way: null, box: null, src: null, url: null, height: null, capped: false, path } };

    expect(openOf(frame)).toEqual({ route: '/about', size: Size.Desktop, path });
  });
});

describe('openOf a state card', () => {
  const state = (kind: string, way: StateWay | null) => ({ ...frames[0], key: `/about::state:${kind}`, variant: { key: `/about::state:${kind}`, route: '/about', kind: NodeKind.State, label: kind, parent: '/about', way, box: null, src: null, url: null, height: null, capped: false, path: null } });

  it.each([
    ['loading', PageStateChoice.Loading],
    ['error', PageStateChoice.Error],
    ['empty', PageStateChoice.Empty],
    ['signed-in', PageStateChoice.SignedIn],
    ['signed-out', PageStateChoice.SignedOut],
    ['not-found', PageStateChoice.NotFound]
  ])('opens the page in its %s state', (kind, choice) => {
    expect(openOf(state(kind, StateWay.Force))).toEqual({ route: '/about', size: Size.Desktop, state: choice });
  });

  it('opens the page alone when the state cannot be forced from the editor', () => {
    expect(openOf(state('loading', StateWay.Data))).toEqual({ route: '/about', size: Size.Desktop });
    expect(openOf(state('loading', null))).toEqual({ route: '/about', size: Size.Desktop });
  });
});
