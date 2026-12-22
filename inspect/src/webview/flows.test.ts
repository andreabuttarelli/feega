import { describe, expect, it } from 'vitest';
import type { PageLink, PageRoute } from '../host/page-route';
import { LinkKind } from '../host/route-links';
import { ARROW_HEAD, DOT_GAP, countLabelsOf, navLabelsOf, ENTRY_INSET, ROW_ENTRY_RISE, SPINE_GAP, SPINE_RADIUS, TREE_START, arrowsOf, edgesOf, headPath, isErrorPage, isInternalRoute, sourcesOf, spinePath } from './flows';
import type { Arrow } from './flows';
import type { CanvasFrame } from './canvas-layout';
import { Size } from './sizes';

const page = (route: string, links?: string[], dynamic = false): PageRoute => ({ route, dynamic, ...(links ? { links } : {}) });

describe('edgesOf', () => {
  it('draws one edge per link to another page', () => {
    expect(edgesOf([page('/', ['/pricing', '/about']), page('/pricing'), page('/about')])).toEqual([
      { from: '/', to: '/pricing' },
      { from: '/', to: '/about' }
    ]);
  });

  it('drops links to unknown pages and to itself, and counts repeats of one page in one edge', () => {
    expect(edgesOf([page('/', ['/', '/nowhere', '/a', '/a']), page('/a')])).toEqual([{ from: '/', to: '/a', count: 2 }]);
  });

  it('points a link into a dynamic page at its pattern', () => {
    expect(edgesOf([page('/blog', ['/blog/hello']), page('/blog/[slug]', undefined, true)])).toEqual([{ from: '/blog', to: '/blog/[slug]' }]);
  });

  it('prefers the page declared exactly over a pattern', () => {
    expect(edgesOf([page('/', ['/blog/new']), page('/blog/new'), page('/blog/[slug]', undefined, true)])).toEqual([{ from: '/', to: '/blog/new' }]);
  });

  it('has no edges when no page links anywhere', () => {
    expect(edgesOf([page('/'), page('/a')])).toEqual([]);
  });
});

const frame = (route: string, x: number, y: number, size = Size.Desktop): CanvasFrame => ({ key: `${route}::${size}`, route, size, dynamic: false, target: route, x, y, width: 1280, height: 800, pageHeight: 800 });

const ref = (to: string, file: string, line: number, kind = LinkKind.Attribute): PageLink => ({ to, file, line, col: 1, kind });
const withRefs = (route: string, refs: PageLink[]): PageRoute => ({ route, dynamic: false, links: refs.map((r) => r.to), refs });

describe('edgesOf with the place of each link', () => {
  it('keeps the file and line of the link an edge comes from', () => {
    const pages = [withRefs('/', [ref('/a', 'src/routes/+page.svelte', 3)]), page('/a')];

    expect(edgesOf(pages)).toEqual([{ from: '/', to: '/a', link: { file: 'src/routes/+page.svelte', line: 3, col: 1, kind: LinkKind.Attribute, path: '/a' } }]);
  });

  it('prefers a link element over a navigation call to the same page', () => {
    const pages = [withRefs('/', [ref('/a', 'p.svelte', 9, LinkKind.Call), ref('/a', 'p.svelte', 2)]), page('/a')];

    expect(edgesOf(pages)[0].link?.line).toBe(2);
  });

  it('folds a link that several pages share into one nav edge from the first page', () => {
    const nav = ref('/c', 'src/routes/+layout.svelte', 4);
    const pages = [withRefs('/', [nav]), withRefs('/a', [nav]), withRefs('/b', [nav]), page('/c')];

    expect(edgesOf(pages)).toEqual([{ from: '/', to: '/c', link: { file: nav.file, line: 4, col: 1, kind: LinkKind.Attribute, path: '/c' }, nav: { id: 'src/routes/+layout.svelte:4>/c', count: 3, expanded: false } }]);
  });

  it('draws the nav link from every page once it is expanded', () => {
    const nav = ref('/c', 'src/routes/+layout.svelte', 4);
    const pages = [withRefs('/', [nav]), withRefs('/a', [nav]), page('/c')];

    const edges = edgesOf(pages, new Set(['src/routes/+layout.svelte:4>/c']));

    expect(edges.map((e) => [e.from, e.to, e.nav?.expanded])).toEqual([['/', '/c', true], ['/a', '/c', true]]);
  });

  it('keeps a link on one page alone', () => {
    const pages = [withRefs('/', [ref('/c', 'a.svelte', 1)]), withRefs('/a', [ref('/c', 'b.svelte', 1)]), page('/c')];

    expect(edgesOf(pages).map((e) => e.nav)).toEqual([undefined, undefined]);
  });

  it('lets a link of its own win over the same edge from a nav', () => {
    const nav = ref('/c', 'layout.svelte', 1);
    const pages = [withRefs('/', [nav, ref('/c', 'home.svelte', 7)]), withRefs('/a', [nav]), page('/c')];

    expect(edgesOf(pages).filter((e) => e.from === '/')).toEqual([{ from: '/', to: '/c', link: { file: 'home.svelte', line: 7, col: 1, kind: LinkKind.Attribute, path: '/c' } }]);
  });
});

describe('arrowsOf', () => {
  it('runs from the right side of the source to the left side of a page to its right', () => {
    const [arrow] = arrowsOf([{ from: '/', to: '/a' }], [frame('/', 0, 0), frame('/a', 2000, 0)]);

    expect(arrow.from).toEqual({ x: 1280, y: 400 });
    expect(arrow.to).toEqual({ x: 2000, y: 400 });
    expect(arrow.d.startsWith('M 1280 400')).toBe(true);
  });

  it('runs on a rail beside the cards when the page is below in the same column', () => {
    const [arrow] = arrowsOf([{ from: '/', to: '/a' }], [frame('/', 0, 0), frame('/a', 0, 1600)]);

    expect(arrow.from).toEqual({ x: 1280, y: 400 });
    expect(arrow.to).toEqual({ x: 1280, y: 2000 });
    expect(arrow.d).toContain('V 1960');
  });

  it('keeps each of several same-column arrows on its own rail', () => {
    const frames = [frame('/', 0, 0), frame('/a', 0, 1600), frame('/b', 0, 3200)];
    const arrows = arrowsOf([{ from: '/', to: '/a' }, { from: '/', to: '/b' }], frames);

    expect(arrows[0].d).not.toBe(arrows[1].d);
  });

  it('uses the desktop card of each page', () => {
    const frames = [frame('/', 0, 0, Size.Phone), frame('/', 0, 0), frame('/a', 2000, 0)];

    expect(arrowsOf([{ from: '/', to: '/a' }], frames)).toHaveLength(1);
  });

  it('skips an edge whose page has no card', () => {
    expect(arrowsOf([{ from: '/', to: '/a' }], [frame('/', 0, 0)])).toEqual([]);
  });

  it('keeps the arrow head the same size on screen at any zoom', () => {
    const [arrow] = arrowsOf([{ from: '/', to: '/a' }], [frame('/', 0, 0), frame('/a', 2000, 0)]);
    const at = (scale: number) => headPath(arrow, scale);
    const span = (head: string) => {
      const xs = head.match(/-?\d+(\.\d+)?/g)!.map(Number).filter((_, i) => i % 2 === 0);
      return Math.max(...xs) - Math.min(...xs);
    };

    expect(span(at(0.25))).toBeCloseTo(span(at(1)) * 4, 5);
    expect(span(at(1))).toBeCloseTo(ARROW_HEAD, 5);
  });
});

describe('arrowsOf from the element of the link', () => {
  const FILE = 'p.svelte';
  const edge = { from: '/', to: '/a', link: { file: FILE, line: 2, col: 99, kind: LinkKind.Attribute, path: '/a' } };
  const at = (y: number, x = 100) => ({ '/': [{ src: `${FILE}:2:1`, tag: 'a', x, y, w: 80, h: 20 }] });

  it('starts just outside the right edge of the element for a page to the right', () => {
    const [arrow] = arrowsOf([edge], [frame('/', 0, 0), frame('/a', 2000, 0)], at(300));

    expect(arrow.from).toEqual({ x: 180 + DOT_GAP, y: 310 });
    expect(arrow.dot).toEqual({ x: 180 + DOT_GAP, y: 310 });
    expect(arrow.source).toEqual({ x: 100, y: 300, w: 80, h: 20 });
    expect(arrow.d.startsWith(`M ${180 + DOT_GAP} 310`)).toBe(true);
  });

  it('starts just outside the left edge of the element for a page to the left', () => {
    const [arrow] = arrowsOf([edge], [frame('/', 3000, 0), frame('/a', 0, 0)], at(300));

    expect(arrow.from).toEqual({ x: 3100 - DOT_GAP, y: 310 });
  });

  it('places the element on the card it was found in', () => {
    const [arrow] = arrowsOf([edge], [frame('/', 500, 1000), frame('/a', 3000, 1000)], at(300));

    expect(arrow.source).toEqual({ x: 600, y: 1300, w: 80, h: 20 });
  });

  it('falls back to the side of the card when the element is below the part of the page shown', () => {
    const [arrow] = arrowsOf([edge], [frame('/', 0, 0), frame('/a', 2000, 0)], at(900));

    expect(arrow.from).toEqual({ x: 1280, y: 400 });
    expect(arrow.source).toBeNull();
    expect(arrow.dot).toEqual({ x: 1280, y: 400 });
  });

  it('falls back when the edge has no link or the page no boxes', () => {
    const plain = arrowsOf([{ from: '/', to: '/a' }], [frame('/', 0, 0), frame('/a', 2000, 0)], at(300));
    const empty = arrowsOf([edge], [frame('/', 0, 0), frame('/a', 2000, 0)]);

    expect([plain[0].source, empty[0].source]).toEqual([null, null]);
  });

  it('names the page it points to and the nav it stands for', () => {
    const nav = { id: 'n', count: 3, expanded: false };
    const [arrow] = arrowsOf([{ ...edge, nav }], [frame('/', 0, 0), frame('/a', 2000, 0)]);

    expect(arrow.target).toBe('/a');
    expect(arrow.nav).toEqual(nav);
  });
});

describe('isInternalRoute', () => {
  it.each(['/feega-not-found', '/blog/feega-not-found', '/__feega-not-found'])('%s is Feega\'s own probe, not a page', (route) => {
    expect(isInternalRoute(route)).toBe(true);
  });

  it.each(['/', '/pricing', '/404', '/not-found'])('%s stays in the picker', (route) => {
    expect(isInternalRoute(route)).toBe(false);
  });
});

describe('isErrorPage', () => {
  it.each(['/404', '/500', '/_error', '/not-found', '/feega-not-found', '/blog/feega-not-found', '/docs/404'])('%s is an error page', (route) => {
    expect(isErrorPage(route)).toBe(true);
  });

  it.each(['/', '/pricing', '/error-handling', '/blog/[slug]', '/404-tips'])('%s is a page to comment on', (route) => {
    expect(isErrorPage(route)).toBe(false);
  });
});

describe('spinePath', () => {
  it('goes left to the spine, down it and back right with rounded corners', () => {
    expect(spinePath({ x: 0, y: 100 }, { x: 0, y: 500 }, -100, 20)).toBe('M 0 100 H -80 Q -100 100 -100 120 V 480 Q -100 500 -80 500 H 0');
  });

  it('shrinks the corners when the cards are close', () => {
    expect(spinePath({ x: 0, y: 100 }, { x: 0, y: 110 }, -100, 20)).toBe('M 0 100 H -95 Q -100 100 -100 105 V 105 Q -100 110 -95 110 H 0');
  });
});

describe('arrowsOf down a state tree', () => {
  const under = (key: string, y: number, height = 600): CanvasFrame => ({ ...frame('/', 0, y), key, height, variant: { key } as CanvasFrame['variant'] });
  const state = { from: '/', to: '/::state:loading', tree: true as const };

  it('leaves the bottom of the left edge of the page, down a spine, into the left edge of the card under it', () => {
    const [arrow] = arrowsOf([state], [frame('/', 0, 0), under('/::state:loading', 1100)]);

    expect(arrow.from).toEqual({ x: 0, y: 800 - TREE_START });
    expect(arrow.to).toEqual({ x: 0, y: 1400 });
    expect(arrow.target).toBe('/::state:loading');
    expect(arrow.d).toBe(spinePath(arrow.from, arrow.to, -SPINE_GAP, SPINE_RADIUS));
  });

  it('leaves the right of the trigger, drops down a spine right of the page and enters the row from the top', () => {
    const box = { x: 100, y: 300, w: 80, h: 20 };
    const [arrow] = arrowsOf([{ ...state, to: '/::branch:b1', box }], [frame('/', 500, 0), under('/::branch:b1', 1100)]);
    const spineX = 500 + 1280 + SPINE_GAP;

    expect(arrow.from).toEqual({ x: 680 + DOT_GAP, y: 310 });
    expect(arrow.source).toEqual({ x: 600, y: 300, w: 80, h: 20 });
    expect(arrow.to).toEqual({ x: 1280 - ENTRY_INSET, y: 1100 });
    expect(arrow.d).toContain(`H ${spineX - SPINE_RADIUS}`);
    expect(arrow.d).toContain(`V ${1100 - ROW_ENTRY_RISE - SPINE_RADIUS}`);
    expect(arrow.d.endsWith(`V 1100`)).toBe(true);
  });
});

describe('arrowsOf into a page with a tree open', () => {
  it('enters near the top of the card so the arrow stays above the tree', () => {
    const [arrow] = arrowsOf([{ from: '/', to: '/a' }], [frame('/', 0, 0), frame('/a', 2000, 0)], {}, new Set(['/a']));

    expect(arrow.to).toEqual({ x: 2000, y: ENTRY_INSET });
  });

  it('keeps the middle of the card for a page without a tree', () => {
    const [arrow] = arrowsOf([{ from: '/', to: '/a' }], [frame('/', 0, 0), frame('/a', 2000, 0)], {}, new Set(['/b']));

    expect(arrow.to).toEqual({ x: 2000, y: 400 });
  });
});


describe('navLabelsOf', () => {
  const nav = (key: string, x: number, y: number, count = 6) => ({ key, dot: { x, y }, nav: { id: key, count, expanded: false } }) as Arrow;

  it('gives one label per page, above the leftmost dot of its nav links', () => {
    const labels = navLabelsOf([nav('/>/a', 300, 40), nav('/>/b', 200, 42), nav('/>/c', 260, 41)]);

    expect(labels).toEqual([{ x: 200, y: 40, text: 'nav ×6' }]);
  });

  it('keeps pages apart', () => {
    expect(navLabelsOf([nav('/>/a', 300, 40), nav('/x>/a', 300, 900, 3)]).map((l) => l.text)).toEqual(['nav ×6', 'nav ×3']);
  });

  it('skips arrows that are not nav links', () => {
    expect(navLabelsOf([{ key: '/>/a', dot: { x: 0, y: 0 }, nav: null } as Arrow])).toEqual([]);
  });
});

describe('which arrows are tree arrows', () => {
  it('marks only the arrows down a tree', () => {
    const under = { ...frame('/', 0, 1100), key: '/::state:loading', variant: {} as CanvasFrame['variant'] };
    const page = arrowsOf([{ from: '/', to: '/a' }, { from: '/', to: '/::state:loading', tree: true }], [frame('/', 0, 0), frame('/a', 2000, 0), under]);

    expect(page.map((arrow) => arrow.tree)).toEqual([false, true]);
  });
});

describe('arrowsOf along a branch chain', () => {
  const card = (key: string, x: number, y: number): CanvasFrame => ({ ...frame('/', x, y), key, height: 600, variant: { key } as CanvasFrame['variant'] });

  it('leaves the element that was clicked and enters the next card from the left, with no spine', () => {
    const box = { x: 100, y: 300, w: 80, h: 20 };
    const [arrow] = arrowsOf([{ from: '/::branch:a', to: '/::branch:b', tree: true, box }], [frame('/', 0, 0), card('/::branch:a', 0, 1100), card('/::branch:b', 2000, 1100)]);

    expect(arrow.from).toEqual({ x: 180 + DOT_GAP, y: 1100 + 310 });
    expect(arrow.to).toEqual({ x: 2000, y: 1100 + 300 });
    expect(arrow.d.startsWith(`M ${180 + DOT_GAP} ${1100 + 310} C`)).toBe(true);
    expect(arrow.d).not.toContain(' V ');
  });
});

describe('countLabelsOf', () => {
  it('labels an arrow that stands for several links, at its start', () => {
    const frames = [frame('/', 0, 0), frame('/a', 2000, 0)];
    const arrows = arrowsOf([{ from: '/', to: '/a', count: 3 }, { from: '/', to: '/b' }], frames);

    expect(countLabelsOf(arrows)).toEqual([{ key: '/>/a', x: arrows[0].dot.x, y: arrows[0].dot.y, text: '×3' }]);
  });
});

describe('edgesOf keeps every link of a pair', () => {
  it('lists the place of each link behind the one edge', () => {
    const pages = [withRefs('/', [ref('/a', 'p.svelte', 2), ref('/a', 'p.svelte', 9, LinkKind.Call)]), page('/a')];
    const [edge] = edgesOf(pages);

    expect(edge.count).toBe(2);
    expect(edge.links?.map((l) => l.line)).toEqual([2, 9]);
  });
});

describe('arrowsOf lists the links behind an arrow', () => {
  const FILE = 'p.svelte';
  const site = (line: number, kind = LinkKind.Attribute) => ({ file: FILE, line, col: 99, kind, path: '/a' });
  const anchors = { '/': [{ src: `${FILE}:2:1`, tag: 'a', x: 100, y: 300, w: 80, h: 20, text: 'Pricing' }, { src: `${FILE}:5:1`, tag: 'a', x: 400, y: 320, w: 60, h: 20 }] };
  const frames = [frame('/', 0, 0), frame('/a', 2000, 0)];

  it('names each link by the text of its element, or by its place in the file', () => {
    const [arrow] = arrowsOf([{ from: '/', to: '/a', count: 3, link: site(2), links: [site(2), site(5), site(9, LinkKind.Call)] }], frames, anchors);

    expect(arrow.links.map((l) => l.label)).toEqual(['Pricing', 'a p.svelte:5', 'p.svelte:9']);
  });

  it('gives each link the box of its element', () => {
    const [arrow] = arrowsOf([{ from: '/', to: '/a', count: 3, link: site(2), links: [site(2), site(5), site(9, LinkKind.Call)] }], frames, anchors);

    expect(arrow.links.map((l) => l.source)).toEqual([{ x: 100, y: 300, w: 80, h: 20 }, { x: 400, y: 320, w: 60, h: 20 }, null]);
  });

  it('has the one link of an edge without a list', () => {
    const [arrow] = arrowsOf([{ from: '/', to: '/a', link: site(2) }], frames, anchors);

    expect(arrow.links).toHaveLength(1);
  });

  it('has no links for a plain edge', () => {
    expect(arrowsOf([{ from: '/', to: '/a' }], frames)[0].links).toEqual([]);
  });
});

describe('sourcesOf', () => {
  it('collects the boxes of every element behind an arrow', () => {
    const box = { x: 1, y: 2, w: 3, h: 4 };
    const [arrow] = arrowsOf([{ from: '/', to: '/a' }], [frame('/', 0, 0), frame('/a', 2000, 0)]);

    expect(sourcesOf({ ...arrow, source: box, links: [{ label: 'a', source: box }, { label: 'b', source: null }] })).toEqual([box]);
    expect(sourcesOf({ ...arrow, source: box, links: [] })).toEqual([box]);
  });
});

const horizontals = (d: string) => {
  const found: { y: number; x1: number; x2: number }[] = [];
  let x = 0;
  let y = 0;
  for (const [, cmd, args] of d.matchAll(/([MHVQ]) ([^MHVQ]+)/g)) {
    const n = args.trim().split(' ').map(Number);
    if (cmd === 'H') {
      found.push({ y, x1: x, x2: n[0] });
    }
    x = cmd === 'V' ? x : n[n.length - (cmd === 'H' ? 1 : 2)];
    y = cmd === 'H' ? y : n[n.length - 1];
  }

  return found;
};

describe('arrowsOf across columns', () => {
  const COLUMN = 1920;

  it('routes through the gutter with square corners rounded, not a curve', () => {
    const [arrow] = arrowsOf([{ from: '/', to: '/a' }], [frame('/', 0, 0), frame('/a', COLUMN, 1000)]);

    expect(arrow.d).not.toContain('C');
    expect(arrow.d).toContain('Q');
    expect(arrow.d.endsWith(`H ${COLUMN}`)).toBe(true);
  });

  it('goes straight when both pages sit at the same height', () => {
    const [arrow] = arrowsOf([{ from: '/', to: '/a' }], [frame('/', 0, 0), frame('/a', COLUMN, 0)]);

    expect(arrow.d).toBe(`M 1280 400 H ${COLUMN}`);
  });

  it('joins one arrow per pair even when pages fan into one target', () => {
    const frames = [frame('/', 0, 0), frame('/b', 0, 1000), frame('/c', 0, 2000), frame('/t', COLUMN, 1000)];
    const arrows = arrowsOf([{ from: '/', to: '/t' }, { from: '/b', to: '/t' }, { from: '/c', to: '/t' }], frames);

    expect(arrows.every((a) => a.d.endsWith(`H ${COLUMN}`))).toBe(true);
    expect(arrows.map((a) => a.to)).toEqual([arrows[0].to, arrows[0].to, arrows[0].to]);
  });

  it('keeps the line out of the cards of a column in between', () => {
    const frames = [frame('/', 0, 0), frame('/m', COLUMN, 0), frame('/t', COLUMN * 2, 0)];
    const [arrow] = arrowsOf([{ from: '/', to: '/t' }], frames);
    const through = horizontals(arrow.d).filter(({ x1, x2 }) => Math.min(x1, x2) < COLUMN + 1280 && Math.max(x1, x2) > COLUMN);

    expect(through.length).toBeGreaterThan(0);
    expect(through.every(({ y }) => y < 0 || y > 800)).toBe(true);
  });

  it('comes back over the top of a page to its left and enters on its right side', () => {
    const [arrow] = arrowsOf([{ from: '/', to: '/a' }], [frame('/', COLUMN, 0), frame('/a', 0, 1000)]);

    expect(arrow.to).toEqual({ x: 1280, y: 1400 });
    expect(arrow.d).not.toContain('C');
  });
});
