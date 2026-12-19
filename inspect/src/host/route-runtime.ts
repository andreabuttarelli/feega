import { basename, dirname } from 'node:path/posix';
import { fillRoute, matchRoute } from '../route-match';
import { matcherNames } from './route-matchers';
import { listingPaths, parentOf } from './route-listing';
import { pageOfFile, type PageRoute } from './page-route';

const ENTRIES_PATH = '/__feega/route-entries';
const MATCH_PATH = '/__feega/route-match';
const MAX_MATCH_CHECKS = 20;
const ENOUGH_EXAMPLES = 10;
const EXAMPLES_PER_ROUTE = 50;
const REQUEST_TIMEOUT_MS = 30_000;
const MAX_PROBES = 8;
const NOT_FOUND = 404;
const GENERATOR_PAGE = /(^|\/)\+page\.svelte$|\.astro$/;
const ROUTE_MODULE = /^\+(page|layout)(\.server)?\.[jt]s$/;

type Params = Record<string, string>;
type Fetcher = (url: string, init?: { signal?: AbortSignal }) => Promise<Response>;

type Deps = {
  base: () => string | null;
  enabled: () => boolean;
  files: () => Promise<Map<string, string>>;
  shown: (routes: PageRoute[]) => Promise<void>;
  fetcher?: Fetcher;
};

const lacking = (page: PageRoute) => page.dynamic && (page.sourced?.length ?? 0) < ENOUGH_EXAMPLES;

const underOrIn = (dir: string, parent: string) => dir === parent || dir.startsWith(`${parent}/`);

const touches = (changed: string, file: string) => changed === file || (ROUTE_MODULE.test(basename(changed)) && underOrIn(dirname(file), dirname(changed)));

export function generatorPages(files: string[]): Map<string, string> {
  const pages = files.filter((file) => GENERATOR_PAGE.test(file)).map((file) => [pageOfFile(file), file] as const);

  return new Map(pages.flatMap(([page, file]) => (page?.dynamic ? [[page.route, file] as const] : [])));
}

export function routeRuntime({ base, enabled, files, shown, fetcher = fetch }: Deps) {
  const found = new Map<string, string[]>();
  const rejected = new Set<string>();
  const asked = new Set<string>();
  let known: PageRoute[] = [];
  let queue: Promise<void> = Promise.resolve();
  let epoch = 0;

  const withEntries = (page: PageRoute): PageRoute => {
    const own = found.get(page.route);
    const kept = (page.sourced ?? []).filter((path) => !rejected.has(path));
    const sourced = [...new Set([...(own ?? []), ...kept])].slice(0, EXAMPLES_PER_ROUTE);

    return own || kept.length !== page.sourced?.length ? { ...page, sourced: sourced.length > 0 ? sourced : undefined } : page;
  };

  const pending = (page: PageRoute): boolean => page.dynamic && base() !== null && lacking(page) && !asked.has(page.route);

  const withFinding = (page: PageRoute): PageRoute => (pending(withEntries(page)) ? { ...withEntries(page), finding: true } : withEntries(page));

  const overlay = (routes: PageRoute[]) => (enabled() ? routes.map(withFinding) : routes);

  async function entriesOf(origin: string, file: string): Promise<Params[]> {
    const url = new URL(`${ENTRIES_PATH}?${new URLSearchParams({ file })}`, origin);
    const reply = await fetcher(url.href, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    const body = reply.ok ? ((await reply.json()) as { entries?: Params[] }) : null;

    return body?.entries ?? [];
  }

  async function listedPaths(origin: string, route: string): Promise<string[]> {
    const reply = await fetcher(new URL(parentOf(route), origin).href, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) }).catch(() => null);
    const html = reply?.ok ? await Promise.resolve().then(() => reply.text()).catch(() => '') : '';

    return listingPaths(route, html);
  }

  async function accepts(origin: string, matcher: string, value: string): Promise<boolean> {
    const url = new URL(`${MATCH_PATH}?${new URLSearchParams({ matcher, value })}`, origin);
    const reply = await fetcher(url.href, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) }).catch(() => null);
    const body = reply?.ok ? ((await reply.json().catch(() => null)) as { match?: boolean } | null) : null;

    return body?.match !== false;
  }

  async function matching(origin: string, route: string, paths: string[]): Promise<string[]> {
    const named = Object.entries(matcherNames(route));
    if (named.length === 0) {
      return paths;
    }
    const kept: string[] = [];

    for (const path of paths.slice(0, MAX_MATCH_CHECKS)) {
      const values = matchRoute(route, path) ?? {};
      const verdicts = await Promise.all(named.map(([param, matcher]) => accepts(origin, matcher, values[param] ?? '')));
      verdicts.every(Boolean) && kept.push(path);
    }

    return kept;
  }

  async function probed(origin: string, candidates: string[]): Promise<string[]> {
    const working: string[] = [];

    for (const path of [...new Set(candidates)].slice(0, MAX_PROBES)) {
      const reply = await fetcher(new URL(path, origin).href, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) }).catch(() => null);
      reply?.ok && working.push(path);
      reply?.status === NOT_FOUND && rejected.add(path);
    }

    return working;
  }

  async function ask(origin: string, page: PageRoute, file: string): Promise<boolean> {
    const mine = epoch;
    asked.add(page.route);
    const entries = await entriesOf(origin, file).catch(() => []);
    const generated = entries.flatMap((params) => fillRoute(page.route, params) ?? []);
    const candidates = generated.length > 0 ? generated : [...(page.sourced ?? []), ...(await listedPaths(origin, page.route))];
    const fitting = await matching(origin, page.route, [...new Set(candidates)]);
    const paths = generated.length > 0 ? fitting : await probed(origin, fitting);
    if (mine !== epoch) {
      return false;
    }
    const had = found.has(page.route);
    if (paths.length > 0) {
      found.set(page.route, [...new Set(paths)]);
    } else {
      found.delete(page.route);
    }
    if (paths.length > 0 || had) {
      await shown(overlay(known));
    }

    return paths.length > 0 || had;
  }

  async function pass() {
    const origin = base();
    if (!enabled() || origin === null) {
      return;
    }
    const mine = epoch;
    const routeFiles = await files();
    if (mine !== epoch) {
      return;
    }

    const waiting = known.filter((candidate) => lacking(withEntries(candidate)) && !asked.has(candidate.route));

    let silent = false;

    for (const page of waiting) {
      if (mine !== epoch) {
        return;
      }
      const file = routeFiles.get(page.route);
      const answered = file ? await ask(origin, page, file) : false;
      if (mine !== epoch) {
        return;
      }
      asked.add(page.route);
      silent ||= !answered;
    }
    if (silent && mine === epoch) {
      await shown(overlay(known));
    }
  }

  const run = (routes: PageRoute[]): Promise<void> => {
    known = routes;
    queue = queue.then(pass, pass);

    return queue;
  };

  async function touched(changed: string[]) {
    const routeFiles = await files();
    const stale = [...routeFiles].filter(([, file]) => changed.some((path) => touches(path, file)));
    stale.forEach(([route]) => asked.delete(route));

    return stale.length > 0 ? run(known) : undefined;
  }

  function reset() {
    epoch++;
    found.clear();
    rejected.clear();
    asked.clear();
    known = [];
  }

  return { overlay, run, touched, reset };
}
