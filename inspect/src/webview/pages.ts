import type { PageRoute } from '../host/page-route';
import { assignExamples, fillRoute, labelOf, matchRoute, paramsOf } from '../route-match';

export enum ExampleKind {
  Found = 'found',
  NotFound = 'not-found'
}

export type PageExample = { path: string; label: string; current: boolean; kind: ExampleKind };

export type PageRow = PageRoute & { current: boolean; kind: ExampleKind; examples: PageExample[]; notFound: PageExample | null };

export type Found = { seen: string[]; linked: string[]; manual: Record<string, string[]> };

export const NOT_FOUND_VALUE = 'feega-not-found';
export const NOT_FOUND_PATH = `/${NOT_FOUND_VALUE}`;
export const LINKED_CAP = 500;

const QUERY_OR_HASH = /[?#].*$/;

const pathOf = (route: string) => route.replace(QUERY_OR_HASH, '');

export const isNotFound = (path: string) => path.split('/').includes(NOT_FOUND_VALUE);

export function seenRoutes(seen: string[], route: string): string[] {
  const path = pathOf(route);
  return seen.includes(path) || isNotFound(path) ? seen : [...seen, path];
}

type Visited = Pick<Found, 'seen' | 'linked'>;

export function foundPerProject() {
  const kept = new Map<string, Visited>();

  return {
    leave: (project: string, visited: Visited) => void kept.set(project, visited),
    enter: (project: string): Visited => kept.get(project) ?? { seen: [], linked: [] }
  };
}

export enum Arrival {
  Typed = 'typed',
  Followed = 'followed'
}

export const canvasTarget = (listed: string | null, path: string, arrival: Arrival): string | null => listed ?? (arrival === Arrival.Typed ? path : null);

export const replacesProject = (current: string, next: string): boolean => current !== '' && current !== next;

export const linkedRoutes = (known: string[], paths: string[]): string[] => [...new Set([...known, ...paths])].slice(0, LINKED_CAP);

export const addExample = (manual: Record<string, string[]>, pattern: string, path: string): Record<string, string[]> => ({
  ...manual,
  [pattern]: [...new Set([...(manual[pattern] ?? []), path])]
});

function examplesOf(page: PageRoute, assigned: string[], manual: string[], here: string): PageExample[] {
  const paths = [...new Set([...assigned, ...(page.sourced ?? []), ...manual.map(pathOf)])];

  return paths.map((path) => ({ path, label: labelOf(page.route, path), current: path === here, kind: ExampleKind.Found }));
}

function notFoundOf(page: PageRoute, here: string): PageExample | null {
  const values = Object.fromEntries(paramsOf(page.route).map(({ name }) => [name, NOT_FOUND_VALUE]));
  const path = fillRoute(page.route, values);

  return path === null ? null : { path, label: NOT_FOUND_VALUE, current: path === here, kind: ExampleKind.NotFound };
}

export function pageRows(routes: PageRoute[], found: Found, current: string): PageRow[] {
  const here = pathOf(current);
  const declared = new Set(routes.map((r) => r.route));
  const patterns = routes.filter((r) => r.dynamic).map((r) => r.route);
  const concrete = [...found.seen, ...found.linked].filter((path) => !declared.has(path));
  const assigned = assignExamples(patterns, concrete);
  const visitedOnly = found.seen
    .filter((route) => !declared.has(route) && !patterns.some((pattern) => matchRoute(pattern, route)))
    .map((route) => ({ route, dynamic: false }));

  return [...routes, ...visitedOnly].map((page) => ({
    ...page,
    current: !page.dynamic && page.route === here,
    kind: ExampleKind.Found,
    notFound: page.dynamic ? notFoundOf(page, here) : null,
    examples: page.dynamic ? examplesOf(page, assigned[page.route], found.manual[page.route] ?? [], here) : []
  }));
}

export function withErrorPage(rows: PageRow[], current: string): PageRow[] {
  if (rows.length === 0) {
    return rows;
  }
  const errorPage: PageRow = { route: NOT_FOUND_PATH, dynamic: false, current: pathOf(current) === NOT_FOUND_PATH, kind: ExampleKind.NotFound, examples: [], notFound: null };

  return [errorPage, ...rows];
}

function pickedFor(row: PageRow, chosen: Record<string, string>): PageExample | undefined {
  const known = (path: string | undefined) => [...row.examples, ...(row.notFound ? [row.notFound] : [])].find((example) => example.path === path);

  return known(chosen[row.route]) ?? row.examples.find((example) => row.sourced?.includes(example.path)) ?? row.examples[0];
}

export const withChosen = (rows: PageRow[], chosen: Record<string, string>): PageRow[] =>
  rows.map((row) => {
    const pick = row.dynamic ? pickedFor(row, chosen) : undefined;

    return pick ? { ...row, examples: [pick, ...row.examples.filter((example) => example !== pick)] } : row;
  });
