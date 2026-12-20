import { describe, expect, it } from 'vitest';
import { EMPTY_NAV, NavIcon, NavTargetKind, type Nav, type NavPin } from './nav-spec';
import { applied, groupPages, movePin, orderedBy, pageSections, pin, setPageOrder, setViewOrder, unpin } from './nav-ops';

const launch: NavPin = { target: { kind: NavTargetKind.View, id: 'launch' }, label: 'Launch', icon: NavIcon.Chart };
const posts: NavPin = { target: { kind: NavTargetKind.Table, id: 'posts' }, label: 'Posts', icon: NavIcon.Table };
const nav = (over: Partial<Nav> = {}): Nav => ({ ...EMPTY_NAV, ...over });

const ok = (result: ReturnType<typeof pin>) => {
  if ('problem' in result) {
    throw new Error(result.problem);
  }

  return result.nav;
};

describe('nav operations', () => {
  it('pins at the end, or at a position, and replaces a pin of the same target', () => {
    const two = ok(pin(ok(pin(nav(), launch)), posts));

    expect(two.pins.map((p) => p.label)).toEqual(['Launch', 'Posts']);
    expect(ok(pin(two, { ...launch, label: 'Renamed' }, 1)).pins.map((p) => p.label)).toEqual(['Posts', 'Renamed']);
  });

  it('refuses a pin the schema would ignore, with the reason', () => {
    expect(pin(nav(), { ...launch, icon: 'rocket' as NavIcon })).toEqual({ problem: expect.stringContaining('icon must be one of') });
    expect(pin(nav(), { ...launch, label: ' ' })).toEqual({ problem: 'label is required' });
  });

  it('unpins a target and says when it was not pinned', () => {
    const pinned = nav({ pins: [launch, posts] });

    expect(ok(unpin(pinned, launch.target)).pins).toEqual([posts]);
    expect(unpin(pinned, { kind: NavTargetKind.Page, id: '/x' })).toEqual({ problem: 'page "/x" is not pinned' });
  });

  it('moves a pin to a new place', () => {
    expect(ok(movePin(nav({ pins: [launch, posts] }), posts.target, 0)).pins.map((p) => p.label)).toEqual(['Posts', 'Launch']);
  });

  it('sets the order of views and of pages', () => {
    expect(ok(setViewOrder(nav(), ['b', 'a'])).views).toEqual(['b', 'a']);
    expect(ok(setPageOrder(nav(), ['/', '/pricing'])).pages.order).toEqual(['/', '/pricing']);
    expect(setViewOrder(nav(), ['a', 'a'])).toEqual({ problem: '"a" is listed twice' });
  });

  it('groups pages and refuses a route in two groups', () => {
    expect(ok(groupPages(nav(), [{ title: 'Marketing', routes: ['/pricing'] }])).pages.groups).toHaveLength(1);
    expect(groupPages(nav(), [{ title: 'A', routes: ['/x'] }, { title: 'B', routes: ['/x'] }])).toEqual({ problem: '"/x" is already in another group' });
  });

  it('keeps an unrelated part of the manifest when one part changes', () => {
    const before = nav({ pins: [launch], views: ['launch'] });

    expect(ok(setPageOrder(before, ['/'])).pins).toEqual([launch]);
  });
});

describe('applying the order', () => {
  const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];

  it('puts the listed items first in the listed order and keeps the rest as they were', () => {
    expect(orderedBy(items, ['c', 'a'], (i) => i.id).map((i) => i.id)).toEqual(['c', 'a', 'b', 'd']);
  });

  it('skips names that no longer exist', () => {
    expect(orderedBy(items, ['gone', 'b'], (i) => i.id).map((i) => i.id)).toEqual(['b', 'a', 'c', 'd']);
  });

  it('leaves the list alone with no order', () => {
    expect(orderedBy(items, [], (i) => i.id)).toEqual(items);
  });

  const pages = [{ route: '/' }, { route: '/pricing' }, { route: '/blog' }, { route: '/about' }];

  it('splits pages into the ungrouped ones, then each group, each in order', () => {
    const sections = pageSections(pages, (p) => p.route, { order: ['/about', '/'], groups: [{ title: 'Marketing', routes: ['/pricing', '/blog'] }] });

    expect(sections.map((s) => [s.title, s.pages.map((p) => p.route)])).toEqual([
      [null, ['/about', '/']],
      ['Marketing', ['/pricing', '/blog']]
    ]);
  });

  it('shows one plain section with no groups, and drops an empty group', () => {
    expect(pageSections(pages, (p) => p.route, { order: [], groups: [] })).toHaveLength(1);
    expect(pageSections(pages, (p) => p.route, { order: [], groups: [{ title: 'Gone', routes: ['/nope'] }] })).toHaveLength(1);
  });

  it('applies a nav to what the manifest names, ignoring what the project lacks', () => {
    expect(applied(nav({ views: ['b', 'zzz'] }), [{ id: 'a' }, { id: 'b' }], (v) => v.id).map((v) => v.id)).toEqual(['b', 'a']);
  });
});
