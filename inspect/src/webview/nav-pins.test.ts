import { describe, expect, it } from 'vitest';
import { EMPTY_NAV, NavIcon, NavTargetKind, type NavPin } from '../host/nav/nav-spec';
import { dropPin, livePins, unpinned } from './nav-pins';

const pin = (kind: NavTargetKind, id: string): NavPin => ({ target: { kind, id }, label: id, icon: NavIcon.Chart });
const nav = (...pins: NavPin[]) => ({ ...EMPTY_NAV, pins });
const known = { views: ['launch'], tables: ['posts'], pages: ['/pricing'] };

describe('livePins', () => {
  it('keeps pins whose target exists and drops the ones the project lost', () => {
    const pins = livePins(nav(pin(NavTargetKind.View, 'launch'), pin(NavTargetKind.View, 'gone'), pin(NavTargetKind.Table, 'posts'), pin(NavTargetKind.Page, '/pricing'), pin(NavTargetKind.Page, '/nope')), known);

    expect(pins.map((p) => p.target.id)).toEqual(['launch', 'posts', '/pricing']);
  });
});

describe('dragging a pin', () => {
  const three = nav(pin(NavTargetKind.View, 'a'), pin(NavTargetKind.View, 'b'), pin(NavTargetKind.View, 'c'));

  it('takes the place of the pin it is dropped on, moving backward', () => {
    const next = dropPin(three, { kind: NavTargetKind.View, id: 'c' }, { kind: NavTargetKind.View, id: 'a' });

    expect(next.pins.map((p) => p.target.id)).toEqual(['c', 'a', 'b']);
  });

  it('takes the place of the pin it is dropped on, moving forward', () => {
    const next = dropPin(three, { kind: NavTargetKind.View, id: 'a' }, { kind: NavTargetKind.View, id: 'c' });

    expect(next.pins.map((p) => p.target.id)).toEqual(['b', 'c', 'a']);
  });

  it('changes nothing when dropped on itself or on something not pinned', () => {
    expect(dropPin(three, { kind: NavTargetKind.View, id: 'a' }, { kind: NavTargetKind.View, id: 'a' })).toEqual(three);
    expect(dropPin(three, { kind: NavTargetKind.View, id: 'a' }, { kind: NavTargetKind.View, id: 'x' })).toEqual(three);
  });

  it('unpins by hand', () => {
    expect(unpinned(three, { kind: NavTargetKind.View, id: 'b' }).pins.map((p) => p.target.id)).toEqual(['a', 'c']);
  });
});
