import { ExampleKind, type PageRow } from './pages';

export type Reached = { route: string; from: string };

const pageOf = (route: string): PageRow => ({ route, dynamic: false, links: [], current: false, kind: ExampleKind.Found, examples: [{ path: route, label: route, current: false, kind: ExampleKind.Found }], notFound: null });

export function withReached(rows: PageRow[], reached: Reached[]): PageRow[] {
  if (reached.length === 0) {
    return rows;
  }
  const known = new Set(rows.map((row) => row.route));
  const fresh = reached.filter((one, i) => !known.has(one.route) && reached.findIndex((other) => other.route === one.route) === i);
  const linked = rows.map((row) => {
    const out = fresh.filter((one) => one.from === row.route).map((one) => one.route);

    return out.length === 0 ? row : { ...row, links: [...(row.links ?? []), ...out], ...(row.refs?.length ? { refs: [...row.refs, ...out.map((to) => ({ ...row.refs![0], to }))] } : {}) };
  });

  return [...linked, ...fresh.map((one) => pageOf(one.route))];
}
