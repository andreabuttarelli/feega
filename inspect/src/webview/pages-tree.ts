import { LayerIcon } from './layer-icons';
import type { PageRow } from './pages';

export enum PageKind {
  Static = 'static',
  Dynamic = 'dynamic',
  Folder = 'folder'
}

export const PAGE_ICON: Record<PageKind, LayerIcon> = {
  [PageKind.Static]: LayerIcon.Page,
  [PageKind.Dynamic]: LayerIcon.PageDynamic,
  [PageKind.Folder]: LayerIcon.Folder
};

export type PageNode = { id: string; label: string; row: PageRow | null; children: PageNode[] };

export const kindOf = (node: PageNode): PageKind => (node.row === null ? PageKind.Folder : node.row.dynamic ? PageKind.Dynamic : PageKind.Static);

export type VisiblePage = { node: PageNode; depth: number; parent: string | null };

type Branch = { row: PageRow | null; branches: Map<string, Branch> };

const SEPARATOR = '/';
const ROOT_ROUTE = '/';

const normal = (query: string) => query.trim().toLowerCase();

const branch = (): Branch => ({ row: null, branches: new Map() });

const partsOf = (route: string) => route.split(SEPARATOR).filter(Boolean);

function place(root: Branch, row: PageRow) {
  let at = root;
  for (const part of partsOf(row.route)) {
    if (!at.branches.has(part)) {
      at.branches.set(part, branch());
    }
    at = at.branches.get(part)!;
  }
  at.row = row;
}

function nodeOf(label: string, path: string, at: Branch, rank: Rank): PageNode {
  const [only] = at.branches;
  if (at.row === null && at.branches.size === 1 && only[1].branches.size > 0) {
    const [part, inner] = only;
    return nodeOf(`${label}${SEPARATOR}${part}`, `${path}${SEPARATOR}${part}`, inner, rank);
  }

  return { id: path, label, row: at.row, children: childrenOf(path, at, rank) };
}

type Rank = (inner: Branch) => number;

const UNRANKED = Number.POSITIVE_INFINITY;

const routesUnder = (at: Branch): string[] => [...(at.row ? [at.row.route] : []), ...[...at.branches.values()].flatMap(routesUnder)];

const childrenOf = (path: string, at: Branch, rank: Rank): PageNode[] =>
  [...at.branches]
    .sort(([a, x], [b, y]) => rank(x) - rank(y) || a.localeCompare(b))
    .map(([part, inner]) => nodeOf(part, `${path}${SEPARATOR}${part}`, inner, rank));

export function buildPagesTree(rows: PageRow[], query: string, order: string[] = []): PageNode[] {
  const needle = normal(query);
  const ranked = new Map(order.map((route, index) => [route, index]));
  const rank: Rank = (inner) => Math.min(UNRANKED, ...routesUnder(inner).map((route) => ranked.get(route) ?? UNRANKED));
  const root = branch();

  for (const row of rows.filter((candidate) => candidate.route.toLowerCase().includes(needle))) {
    place(root, row);
  }

  const top = childrenOf('', root, rank);

  return root.row ? [{ id: ROOT_ROUTE, label: ROOT_ROUTE, row: root.row, children: [] }, ...top] : top;
}

export function visiblePages(nodes: PageNode[], open: ReadonlySet<string>, expandAll: boolean, depth = 0, parent: string | null = null): VisiblePage[] {
  return nodes.flatMap((node) => {
    const here: VisiblePage = { node, depth, parent };
    if (!(expandAll || open.has(node.id))) {
      return [here];
    }

    return [here, ...visiblePages(node.children, open, expandAll, depth + 1, node.id)];
  });
}
