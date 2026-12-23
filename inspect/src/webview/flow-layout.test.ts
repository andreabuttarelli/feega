import { describe, expect, it } from 'vitest';
import { COLUMN_GAP, ROW_GAP, ROW_HEAD } from './canvas-layout';
import { CHAIN_GAP, FLOW_COLUMN_GAP, FLOW_ROW_HEAD, columnsOfPages, layoutFlows, leadFirst, shownDevices, toggleDevice } from './flow-layout';
import { COMPACT_HEIGHT } from './canvas-layout';
import { NodeKind, type TreeNode } from './flow-tree';
import { Size, SIZES } from './sizes';

const edge = (from: string, to: string) => ({ from, to });
const pages = (...routes: string[]) => routes.map((route) => ({ route, dynamic: false }));

describe('columnsOfPages', () => {
  it('puts the home page alone in the first column', () => {
    expect(columnsOfPages(['/a', '/', '/b'])[0]).toEqual(['/']);
  });

  it('groups pages by their first path segment, parent first', () => {
    const columns = columnsOfPages(['/', '/blog/b', '/blog', '/alternatives/x', '/blog/a', '/alternatives']);

    expect(columns).toEqual([['/'], ['/alternatives', '/alternatives/x'], ['/blog', '/blog/a', '/blog/b']]);
  });

  it('shares columns between top-level pages that have no children', () => {
    expect(columnsOfPages(['/', '/cookies', '/agencies', '/terms'])).toEqual([['/'], ['/agencies', '/cookies', '/terms']]);
  });

  it('splits a long group into several columns', () => {
    const blog = Array.from({ length: 8 }, (_, i) => `/blog/p${i}`);

    expect(columnsOfPages(['/', ...blog]).map((c) => c.length)).toEqual([1, 6, 2]);
  });

  it('has no columns without pages', () => {
    expect(columnsOfPages([])).toEqual([]);
  });
});

describe('devices on a card', () => {
  it('shows the desktop card alone until a device is asked for', () => {
    expect(shownDevices({}, '/a')).toEqual([Size.Desktop]);
    expect(shownDevices({ '/a': [Size.Phone, Size.Xl, Size.Tablet] }, '/a')).toEqual([Size.Desktop, Size.Xl, Size.Tablet, Size.Phone]);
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
  it('wraps many columns into rows so the shape stays wide', () => {
    const routes = Array.from({ length: 12 }, (_, i) => `/g${i}/${i}`).flatMap((r) => [r.split('/').slice(0, 2).join('/'), r]);
    const { bounds } = layoutFlows(pages('/', ...routes), columnsOfPages(['/', ...routes]), {}, {});

    expect(bounds.width / bounds.height).toBeLessThan(3);
    expect(bounds.width / bounds.height).toBeGreaterThan(1);
  });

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

    expect(a.y).toBe(FLOW_ROW_HEAD);
    expect(b.y).toBe(FLOW_ROW_HEAD + a.height + ROW_GAP + FLOW_ROW_HEAD);
  });

  it('makes one desktop frame per page', () => {
    const { frames } = layoutFlows(pages('/', '/a'), [['/'], ['/a']], {}, {});

    expect(frames.map((f) => f.size)).toEqual([Size.Desktop, Size.Desktop]);
  });

  it('widens the column of a page that shows more devices', () => {
    const { frames } = layoutFlows(pages('/', '/a'), [['/'], ['/a']], { '/': [Size.Desktop, Size.Phone] }, {});
    const next = frames.find((f) => f.route === '/a')!;

    expect(frames.filter((f) => f.route === '/').map((f) => f.size)).toEqual([Size.Desktop, Size.Phone]);
    expect(frames.find((f) => f.route === '/' && f.size === Size.Phone)!.x).toBe(desktop + COLUMN_GAP);
    expect(next).toBeDefined();
  });

  it('gives each page a label row and the bounds of every frame', () => {
    const { rows, bounds, frames } = layoutFlows(pages('/', '/a'), [['/'], ['/a']], {}, {});

    expect(rows.map((r) => [r.route, r.x, r.y])).toEqual([['/', 0, 0], ['/a', desktop + FLOW_COLUMN_GAP, 0]]);
    expect(bounds.width).toBe(Math.max(...frames.map((f) => f.x + f.width)));
  });
});

describe('layoutFlows with a state tree', () => {
  const node = (route: string, key: string, height: number | null = null): TreeNode => ({ key, route, kind: NodeKind.State, label: key, parent: route, way: null, box: null, src: null, url: null, height, capped: false });
  const two = [['/'], ['/a']];

  it('stacks the cards under the page they belong to', () => {
    const tree = { '/': [node('/', '/::state:a', 700), node('/', '/::state:b', 500)] };
    const { frames } = layoutFlows(pages('/', '/a'), two, {}, {}, tree);
    const page = frames.find((f) => f.key === '/::desktop')!;
    const [a, b] = ['/::state:a', '/::state:b'].map((key) => frames.find((f) => f.key === key)!);

    expect([a.x, a.width, a.height]).toEqual([0, SIZES[Size.Desktop].width, 700]);
    expect(a.y).toBe(page.y + page.height + ROW_GAP);
    expect(b.y).toBe(a.y + a.height + ROW_GAP);
  });

  it('gives a card without a picture a compact height', () => {
    const { frames } = layoutFlows(pages('/'), [['/']], {}, {}, { '/': [node('/', '/::state:a')] });

    expect(frames.find((f) => f.key === '/::state:a')!.height).toBe(COMPACT_HEIGHT);
  });

  it('marks each card of the tree with its node', () => {
    const tree = { '/': [node('/', '/::state:a')] };
    const { frames } = layoutFlows(pages('/'), [['/']], {}, {}, tree);

    expect(frames.find((f) => f.key === '/::state:a')!.variant).toBe(tree['/'][0]);
  });

  it('pushes the next page of the column below its tree', () => {
    const tree = { '/a': [node('/a', '/a::state:a', 700)] };
    const { frames } = layoutFlows(pages('/', '/a', '/b'), [['/'], ['/a', '/b']], {}, {}, tree);
    const last = frames.find((f) => f.key === '/a::state:a')!;

    expect(frames.find((f) => f.key === '/b::desktop')!.y).toBe(last.y + last.height + ROW_GAP + FLOW_ROW_HEAD);
  });

  it('keeps the rows the same height as before when nothing is under a page', () => {
    const { rows } = layoutFlows(pages('/'), [['/']], {}, {});

    expect(rows[0].height).toBe(FLOW_ROW_HEAD + SIZES[Size.Desktop].height!);
  });
});

describe('layoutFlows with branch chains', () => {
  const link = (route: string, key: string, parent: string, height = 700): TreeNode => ({ key, route, kind: NodeKind.Branch, label: key, parent, way: null, box: null, src: null, url: null, height, capped: false, path: null });
  const at = (frames: ReturnType<typeof layoutFlows>['frames'], key: string) => frames.find((f) => f.key === key)!;

  it('puts a chain on one row, each card to the right of the one that opened it', () => {
    const tree = { '/': [link('/', 'a', '/'), link('/', 'b', 'a'), link('/', 'c', 'b')] };
    const { frames } = layoutFlows(pages('/'), [['/']], {}, {}, tree);
    const [a, b, c] = ['a', 'b', 'c'].map((key) => at(frames, key));

    expect(b.y).toBe(a.y);
    expect(c.y).toBe(a.y);
    expect(b.x).toBe(a.x + a.width + CHAIN_GAP);
    expect(c.x).toBe(b.x + b.width + CHAIN_GAP);
  });

  it('stacks sibling branches as separate rows under the page', () => {
    const tree = { '/': [link('/', 'a', '/', 700), link('/', 'b', '/', 500)] };
    const { frames } = layoutFlows(pages('/'), [['/']], {}, {}, tree);
    const [a, b] = ['a', 'b'].map((key) => at(frames, key));

    expect(b.x).toBe(a.x);
    expect(b.y).toBe(a.y + a.height + ROW_GAP);
  });

  it('starts a second child of a card on a row of its own, in the same column', () => {
    const tree = { '/': [link('/', 'a', '/'), link('/', 'b', 'a'), link('/', 'c', 'a')] };
    const { frames } = layoutFlows(pages('/'), [['/']], {}, {}, tree);
    const [b, c] = ['b', 'c'].map((key) => at(frames, key));

    expect(c.x).toBe(b.x);
    expect(c.y).toBeGreaterThan(b.y);
  });

  it('makes a row as tall as its tallest card', () => {
    const tree = { '/': [link('/', 'a', '/', 500), link('/', 'b', 'a', 900), link('/', 'next', '/', 400)] };
    const { frames } = layoutFlows(pages('/'), [['/']], {}, {}, tree);

    expect(at(frames, 'next').y).toBe(at(frames, 'a').y + 900 + ROW_GAP);
  });

  it('widens the bounds to the end of the longest row', () => {
    const tree = { '/': [link('/', 'a', '/'), link('/', 'b', 'a')] };
    const { bounds, frames } = layoutFlows(pages('/'), [['/']], {}, {}, tree);

    expect(bounds.width).toBe(at(frames, 'b').x + at(frames, 'b').width);
  });

  it('keeps the head above a page just tall enough for its label, so the label sits on the card', () => {
    expect(FLOW_ROW_HEAD).toBeLessThan(ROW_HEAD);
  });
});

describe('leadFirst', () => {
  const row = (devices: Record<string, Size[]>) => layoutFlows(pages('/', '/about'), [['/', '/about']], devices, {}).frames.filter((f) => !f.variant);
  const order = (frames: { route: string; size: Size; x: number; y: number }[], route: string) => frames.filter((f) => f.route === route).sort((a, b) => a.x - b.x).map((f) => f.size);

  it('puts the phone frame at the left of each page, the desktop after it', () => {
    const frames = leadFirst(row({ '/': [Size.Phone], '/about': [Size.Phone] }), Size.Phone);

    expect(order(frames, '/')).toEqual([Size.Phone, Size.Desktop]);
    expect(order(frames, '/about')).toEqual([Size.Phone, Size.Desktop]);
  });

  it('keeps the same left edge and the same room between frames', () => {
    const before = row({ '/': [Size.Phone] }).filter((f) => f.route === '/');
    const after = leadFirst(row({ '/': [Size.Phone] }), Size.Phone).filter((f) => f.route === '/').sort((a, b) => a.x - b.x);

    expect(after[0].x).toBe(Math.min(...before.map((f) => f.x)));
    expect(after[1].x).toBe(after[0].x + after[0].width + COLUMN_GAP);
  });

  it('leaves a desktop-led layout as it is', () => {
    const frames = row({ '/': [Size.Phone] });

    expect(leadFirst(frames, Size.Desktop)).toBe(frames);
  });
});
