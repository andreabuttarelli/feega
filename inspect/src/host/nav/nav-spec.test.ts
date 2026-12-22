import { describe, expect, it } from 'vitest';
import { EMPTY_NAV, NavIcon, NavTargetKind, parseNav } from './nav-spec';

const pin = { target: { kind: 'view', id: 'launch' }, label: 'Launch', icon: 'chart' };

describe('parseNav', () => {
  it('reads an empty file as an empty manifest', () => {
    expect(parseNav('{}')).toEqual({ nav: EMPTY_NAV, ignored: [] });
  });

  it('reads pins, view order, page order and groups', () => {
    const { nav, ignored } = parseNav(JSON.stringify({ pins: [pin], views: ['launch', 'signups'], pages: { order: ['/', '/pricing'], groups: [{ title: 'Marketing', routes: ['/pricing'] }] } }));

    expect(ignored).toEqual([]);
    expect(nav.pins).toEqual([{ target: { kind: NavTargetKind.View, id: 'launch' }, label: 'Launch', icon: NavIcon.Chart }]);
    expect(nav.views).toEqual(['launch', 'signups']);
    expect(nav.pages).toEqual({ order: ['/', '/pricing'], groups: [{ title: 'Marketing', routes: ['/pricing'] }] });
  });

  it('never throws on text that is not JSON, and says so', () => {
    expect(parseNav('{ nope')).toEqual({ nav: EMPTY_NAV, ignored: [{ at: 'file', reason: 'The file is not valid JSON' }] });
  });

  it('ignores a pin with an unknown target kind and keeps the others', () => {
    const { nav, ignored } = parseNav(JSON.stringify({ pins: [{ ...pin, target: { kind: 'script', id: 'x' } }, pin] }));

    expect(nav.pins).toHaveLength(1);
    expect(ignored).toEqual([{ at: 'pins[0]', reason: 'target.kind must be one of view, table, page' }]);
  });

  it('ignores a pin with an icon outside the fixed set', () => {
    const { nav, ignored } = parseNav(JSON.stringify({ pins: [{ ...pin, icon: 'https://x.test/icon.svg' }] }));

    expect(nav.pins).toEqual([]);
    expect(ignored[0]).toMatchObject({ at: 'pins[0]', reason: expect.stringContaining('icon must be one of chart') });
  });

  it('ignores a pin without a label and a duplicate target', () => {
    const { nav, ignored } = parseNav(JSON.stringify({ pins: [{ ...pin, label: '' }, pin, pin] }));

    expect(nav.pins).toHaveLength(1);
    expect(ignored.map((i) => i.at)).toEqual(['pins[0]', 'pins[2]']);
  });

  it('ignores a page pin whose route does not start with a slash', () => {
    const { ignored } = parseNav(JSON.stringify({ pins: [{ ...pin, target: { kind: 'page', id: 'pricing' } }] }));

    expect(ignored[0].reason).toMatch(/route/);
  });

  it('ignores order entries that are not text and group routes already grouped', () => {
    const { nav, ignored } = parseNav(JSON.stringify({ views: ['a', 3, 'a'], pages: { groups: [{ title: 'A', routes: ['/x'] }, { title: 'B', routes: ['/x', '/y'] }, { routes: ['/z'] }] } }));

    expect(nav.views).toEqual(['a']);
    expect(nav.pages.groups).toEqual([{ title: 'A', routes: ['/x'] }, { title: 'B', routes: ['/y'] }]);
    expect(ignored.map((i) => i.at)).toEqual(['views[1]', 'views[2]', 'pages.groups[1].routes[0]', 'pages.groups[2]']);
  });
});
