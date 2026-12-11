import { describe, expect, it } from 'vitest';
import { COLUMN_GAP, ROW_GAP, ROW_HEAD } from './canvas-layout';
import { FLOW_COLUMN_GAP, columnsOfPages, layoutFlows, shownDevices, toggleDevice } from './flow-layout';
import { Size, SIZES } from './sizes';

const edge = (from: string, to: string) => ({ from, to });
const pages = (...routes: string[]) => routes.map((route) => ({ route, dynamic: false }));

describe('columnsOfPages', () => {
  it('puts the home page first and each page one column after the page that links to it', () => {
    const edges = [edge('/', '/pricing'), edge('/', '/about'), edge('/pricing', '/signup')];

    expect(columnsOfPages(['/signup', '/about', '/pricing', '/'], edges)).toEqual([['/'], ['/pricing', '/about'], ['/signup']]);
  });

  it('takes the shortest way to a page', () => {
    const edges = [edge('/', '/a'), edge('/a', '/b'), edge('/', '/b')];

    expect(columnsOfPages(['/', '/a', '/b'], edges)).toEqual([['/'], ['/a', '/b']]);
  });

  it('puts pages nothing links to in a last column', () => {
    expect(columnsOfPages(['/', '/a', '/lost'], [edge('/', '/a')])).toEqual([['/'], ['/a'], ['/lost']]);
  });

  it('survives a loop', () => {
    expect(columnsOfPages(['/', '/a'], [edge('/', '/a'), edge('/a', '/')])).toEqual([['/'], ['/a']]);
  });

  it('starts from the first page when there is no home page', () => {
    expect(columnsOfPages(['/a', '/b'], [edge('/a', '/b')])).toEqual([['/a'], ['/b']]);
  });

  it('has no columns without pages', () => {
    expect(columnsOfPages([], [])).toEqual([]);
  });
});

describe('devices on a card', () => {
  it('shows the desktop card alone until a device is asked for', () => {
    expect(shownDevices({}, '/a')).toEqual([Size.Desktop]);
  });

  it('adds a device after the desktop and drops it again', () => {
    const phone = toggleDevice({}, '/a', Size.Phone);

    expect(shownDevices(phone, '/a')).toEqual([Size.Desktop, Size.Phone]);
    expect(shownDevices(toggleDevice(phone, '/a', Size.Phone), '/a')).toEqual([Size.Desktop]);
  });

  it('keeps tablet before phone whatever the click order', () => {
    const both = toggleDevice(toggleDevice({}, '/a', Size.Phone), '/a', Size.Tablet);

    expect(shownDevices(both, '/a')).toEqual([Size.Desktop, Size.Tablet, Size.Phone]);
  });

  it('never drops the desktop card', () => {
    expect(shownDevices(toggleDevice({}, '/a', Size.Desktop), '/a')).toEqual([Size.Desktop]);
  });
});

describe('layoutFlows', () => {
  const desktop = SIZES[Size.Desktop].width!;
  const two = [['/'], ['/a', '/b']];

  it('places a column to the right of the one before it', () => {
    const { frames } = layoutFlows(pages('/', '/a', '/b'), two, {}, {});
    const at = (route: string) => frames.find((f) => f.route === route)!;

    expect(at('/').x).toBe(0);
    expect(at('/a').x).toBe(desktop + FLOW_COLUMN_GAP);
    expect(at('/b').x).toBe(at('/a').x);
  });

  it('stacks the pages of a column and leaves room for their names', () => {
    const { frames } = layoutFlows(pages('/', '/a', '/b'), two, {}, {});
    const a = frames.find((f) => f.route === '/a')!;
    const b = frames.find((f) => f.route === '/b')!;

    expect(a.y).toBe(ROW_HEAD);
    expect(b.y).toBe(ROW_HEAD + a.height + ROW_GAP + ROW_HEAD);
  });

  it('makes one desktop frame per page', () => {
    const { frames } = layoutFlows(pages('/', '/a'), [['/'], ['/a']], {}, {});

    expect(frames.map((f) => f.size)).toEqual([Size.Desktop, Size.Desktop]);
  });

  it('widens the column of a page that shows more devices', () => {
    const { frames } = layoutFlows(pages('/', '/a'), [['/'], ['/a']], { '/': [Size.Desktop, Size.Phone] }, {});
    const next = frames.find((f) => f.route === '/a')!;

    expect(frames.filter((f) => f.route === '/').map((f) => f.size)).toEqual([Size.Desktop, Size.Phone]);
    expect(next.x).toBe(desktop + COLUMN_GAP + SIZES[Size.Phone].width! + FLOW_COLUMN_GAP);
  });

  it('gives each page a label row and the bounds of every frame', () => {
    const { rows, bounds, frames } = layoutFlows(pages('/', '/a'), [['/'], ['/a']], {}, {});

    expect(rows.map((r) => [r.route, r.x, r.y])).toEqual([['/', 0, 0], ['/a', desktop + FLOW_COLUMN_GAP, 0]]);
    expect(bounds.width).toBe(Math.max(...frames.map((f) => f.x + f.width)));
  });
});
