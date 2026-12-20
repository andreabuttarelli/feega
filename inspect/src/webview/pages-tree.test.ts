import { describe, expect, it } from 'vitest';
import { ExampleKind, type PageRow } from './pages';
import { LayerIcon } from './layer-icons';
import { PAGE_ICON, PageKind, buildPagesTree, kindOf, visiblePages, type PageNode } from './pages-tree';

const page = (route: string): PageRow => ({ route, dynamic: route.includes('['), current: false, kind: ExampleKind.Found, examples: [], notFound: null });

const shape = (nodes: PageNode[]): unknown[] => nodes.map((n) => (n.children.length > 0 ? { [n.label]: shape(n.children), page: n.row !== null } : n.label));

describe('buildPagesTree', () => {
  it('puts the root first and nests routes by segment', () => {
    const tree = buildPagesTree([page('/about'), page('/'), page('/integrations/[slug=editor]'), page('/integrations')], '');

    expect(shape(tree)).toEqual(['/', 'about', { integrations: ['[slug=editor]'], page: true }]);
  });

  it('orders siblings by the navigation manifest, then alphabetically', () => {
    const tree = buildPagesTree([page('/about'), page('/blog'), page('/pricing'), page('/zeta')], '', ['/pricing', '/zeta']);

    expect(shape(tree)).toEqual(['pricing', 'zeta', 'about', 'blog']);
  });

  it('orders a folder by its own page, or the first listed page under it', () => {
    const tree = buildPagesTree([page('/about'), page('/docs/intro'), page('/docs/setup')], '', ['/docs/setup', '/about']);

    expect(shape(tree)).toEqual([{ docs: ['setup', 'intro'], page: false }, 'about']);
  });

  it('makes a segment that is not a page a plain folder', () => {
    const tree = buildPagesTree([page('/alternatives/[slug]'), page('/alternatives/all')], '');

    expect(shape(tree)).toEqual([{ alternatives: ['[slug]', 'all'], page: false }]);
  });

  it('folds a chain of folders that are not pages into one row', () => {
    const tree = buildPagesTree([page('/src/routes/preview/[id]')], '');

    expect(shape(tree)).toEqual([{ 'src/routes/preview': ['[id]'], page: false }]);
    expect(tree[0].id).toBe('/src/routes/preview');
  });

  it('keeps one node per route and gives it the row', () => {
    const [about] = buildPagesTree([page('/about')], '');

    expect(about.row?.route).toBe('/about');
    expect(about.id).toBe('/about');
  });

  it('keeps matching routes with their ancestors, ignoring case', () => {
    const tree = buildPagesTree([page('/blog'), page('/blog/[slug]'), page('/about')], 'SLUG');

    expect(shape(tree)).toEqual([{ blog: ['[slug]'], page: false }]);
  });

  it('is empty when nothing matches', () => {
    expect(buildPagesTree([page('/about')], 'zzz')).toEqual([]);
  });
});

describe('visiblePages', () => {
  const tree = buildPagesTree([page('/blog'), page('/blog/[slug]')], '');

  it('hides the children of a closed node', () => {
    expect(visiblePages(tree, new Set(), false).map((v) => v.node.label)).toEqual(['blog']);
  });

  it('shows the children of an open node, one level deeper', () => {
    expect(visiblePages(tree, new Set(['/blog']), false).map((v) => [v.node.label, v.depth, v.parent])).toEqual([
      ['blog', 0, null],
      ['[slug]', 1, '/blog']
    ]);
  });

  it('opens everything when asked to expand all', () => {
    expect(visiblePages(tree, new Set(), true)).toHaveLength(2);
  });
});

describe('kindOf', () => {
  const [folder, about, post] = [...buildPagesTree([page('/a/b'), page('/a/c')], ''), ...buildPagesTree([page('/about'), page('/blog/[slug]')], '')];

  it('tells a plain folder, a static page and a dynamic route apart', () => {
    expect(kindOf(folder)).toBe(PageKind.Folder);
    expect(kindOf(about)).toBe(PageKind.Static);
    expect(kindOf(buildPagesTree([page('/blog/[slug]')], '')[0].children[0])).toBe(PageKind.Dynamic);
    expect(post).toBeDefined();
  });

  it('gives each kind its own icon', () => {
    expect(new Set(Object.values(PAGE_ICON)).size).toBe(Object.values(PageKind).length);
    expect(PAGE_ICON[PageKind.Folder]).toBe(LayerIcon.Folder);
    expect(PAGE_ICON[PageKind.Static]).toBe(LayerIcon.Page);
    expect(PAGE_ICON[PageKind.Dynamic]).toBe(LayerIcon.PageDynamic);
  });
});
