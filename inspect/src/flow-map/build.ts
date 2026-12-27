import { statesOf as cardStatesOf } from '../host/route-states';
import { diskFiles, type ProjectFiles } from './files';
import { frameworkIdOf, type Endpoint, type Framework, type PageSource } from './framework';
import { guardsOf, type Guard } from './guards';
import { componentsOf } from './imports';
import { layoutMap } from './layout';
import { outsideRefs, refsOf } from './refs';
import { resolve } from './resolve';
import { checksOf, followed } from './state-detect';
import { firstText, mergedStates, serverStates, templateStates, type Found } from './states';
import { nextJs } from './nextjs';
import { svelteKit } from './sveltekit';
import { titleOf } from './titles';
import { EdgeKind, EntryKind, MapFramework, Mark, StateKind, type FlowMapData, type MapEdge, type MapEntry, type MapScreen, type RawRef, type RecordedPath } from './types';

export type BuildInput = { project: string; files: ProjectFiles; lastLook?: number | null; opened?: string[] | null; recorded?: RecordedPath[]; dirty?: string[] | null };

const SHARED_MIN = 3;
const STATES_KEPT = 8;
const HOME = '/';
const NOT_FOUND_FILE = /(^|\/)(\+error\.svelte|not-found\.[jt]sx?)$/;
const ENTRY_KINDS: { kind: EntryKind; pattern: RegExp; note: string }[] = [
  { kind: EntryKind.Sitemap, pattern: /sitemap|robots/, note: 'a search engine reads the list' },
  { kind: EntryKind.Payment, pattern: /stripe|checkout|billing|payment|paddle/, note: 'back from the payment' },
  { kind: EntryKind.Auth, pattern: /auth|callback|confirm|verify|oauth|magic|reset|invite/, note: 'an email or a sign-in provider sends the person here' },
  { kind: EntryKind.Endpoint, pattern: /./, note: 'a call from outside ends on a screen' }
];

type Site = { raw: RawRef; target: string; via: string | null };

const FRAMEWORKS: Partial<Record<MapFramework, Framework>> = { [MapFramework.SvelteKit]: svelteKit, [MapFramework.NextJs]: nextJs };

const emptyMap = (project: string, framework: MapFramework, note: string): FlowMapData => ({ project, framework, note, entries: [], screens: [], edges: [], layout: { placements: [], arrows: [], columns: [], width: 0, height: 0 }, recorded: [], notFound: null });

const cached = <T>(store: Map<string, T>, key: string, make: () => T): T => {
  if (!store.has(key)) {
    store.set(key, make());
  }

  return store.get(key)!;
};

function sitesOf(refs: RawRef[], routes: string[], endpoints: Endpoint[], endpointRefs: (file: string) => RawRef[]): Site[] {
  const endpointRoutes = endpoints.map((one) => one.route);

  return refs.flatMap((raw): Site[] => {
    const target = resolve(routes, raw.to);
    if (target !== null) {
      return [{ raw, target, via: null }];
    }
    const endpoint = resolve(endpointRoutes, raw.to);
    const file = endpoints.find((one) => one.route === endpoint)?.file;

    return file ? endpointRefs(file).flatMap((inner) => (resolve(routes, inner.to) ? [{ raw, target: resolve(routes, inner.to)!, via: raw.to }] : [])) : [];
  });
}

const edgeOf = (from: string, site: Site): MapEdge => ({ id: `${from}>${site.target}`, from, to: site.target, kind: site.raw.kind, file: site.raw.file, line: site.raw.line, path: site.raw.to, text: site.via ? `through ${site.via}` : site.raw.text, count: 1, shared: 1 });

function addEdge(edges: Map<string, MapEdge>, edge: MapEdge) {
  const kept = edges.get(edge.id);
  kept ? (kept.count += 1) : edges.set(edge.id, edge);
}

function collapseShared(sites: { from: string; site: Site }[]): { from: string; site: Site; shared: number }[] {
  const groups = new Map<string, { from: string; site: Site }[]>();
  for (const one of sites) {
    const key = `${one.site.raw.file}:${one.site.raw.line}>${one.site.target}`;
    groups.set(key, [...(groups.get(key) ?? []), one]);
  }

  return [...groups.values()].flatMap((group) => {
    const pages = new Set(group.map((one) => one.from));
    if (pages.size < SHARED_MIN) {
      return group.map((one) => ({ ...one, shared: 1 }));
    }
    const first = group.find((one) => one.from === HOME) ?? group[0];

    return [{ ...first, shared: pages.size }];
  });
}

function entriesOf(guards: Guard[], pages: PageSource[], endpoints: Endpoint[], edges: MapEdge[], sitemapTargets: Site[], payment: Site[], mail: Site[], endpointRefs: (file: string) => RawRef[], routes: string[]) {
  const entries: MapEntry[] = [];
  const out: MapEdge[] = [];
  const entry = (id: string, kind: EntryKind, title: string, note: string, sites: Site[], file: string | null) => {
    if (sites.length === 0) {
      return;
    }
    entries.push({ id, kind, title, note, file, line: sites[0].raw.line });
    const seen = new Set<string>();
    for (const site of sites) {
      const edge = edgeOf(id, site);
      !seen.has(edge.id) && seen.add(edge.id) && out.push(edge);
    }
  };

  if (routes.includes(HOME)) {
    entry('in:home', EntryKind.Public, 'the address', 'someone opens the site', [{ raw: { to: HOME, kind: EdgeKind.Link, line: 1, file: pages.find((page) => page.route === HOME)!.file, text: null }, target: HOME, via: null }], null);
  }
  entry('in:sitemap', EntryKind.Sitemap, 'search results', 'pages the sitemap lists', sitemapTargets, sitemapTargets[0]?.raw.file ?? null);
  const protectedPages = pages.filter((page) => guards.some((guard) => guard.applies(page)));
  const guardSites = guards.map((guard) => ({ raw: { to: guard.target, kind: EdgeKind.Redirect, line: guard.line, file: guard.file, text: null }, target: guard.target, via: null }));
  entry('in:protected', EntryKind.Protected, 'a link to a page', `not signed in yet, ${protectedPages.length} screens ask for it`, guardSites, guards[0]?.file ?? null);
  entry('in:payment', EntryKind.Payment, 'back from the payment', 'paid, or gave up', payment, payment[0]?.raw.file ?? null);
  entry('in:email', EntryKind.Auth, 'the link in an email', 'the link we send', mail, mail[0]?.raw.file ?? null);
  const linked = new Set(edges.filter((edge) => edge.text?.startsWith('through ')).map((edge) => edge.text!.slice('through '.length)));
  for (const endpoint of endpoints) {
    if ([...linked].some((path) => resolve([endpoint.route], path))) {
      continue;
    }
    const kind = ENTRY_KINDS.find((one) => one.pattern.test(endpoint.route))!;
    const sites = endpointRefs(endpoint.file).flatMap((raw) => (resolve(routes, raw.to) ? [{ raw, target: resolve(routes, raw.to)!, via: null }] : []));
    kind.kind !== EntryKind.Sitemap && entry(`in:endpoint:${endpoint.route}`, kind.kind, endpoint.route.replace(/^\//, '').replace(/\//g, ' '), kind.note, sites, endpoint.file);
  }

  return { entries, out };
}

const OUTSIDE_ENTRY = /^in:(payment|email|endpoint)/;

function reach(depth: Map<string, number>, seeds: string[], edges: MapEdge[]) {
  let layer = [...new Set(seeds)].filter((route) => !depth.has(route));
  layer.forEach((route) => depth.set(route, 1));

  for (let level = 2; layer.length > 0; level++) {
    const next = [...new Set(edges.filter((edge) => layer.includes(edge.from) && !depth.has(edge.to)).map((edge) => edge.to))];
    next.forEach((route) => depth.set(route, level));
    layer = next;
  }
}

function depthsOf(entryEdges: MapEdge[], edges: MapEdge[]): Map<string, number> {
  const depth = new Map<string, number>();
  reach(depth, entryEdges.filter((edge) => !OUTSIDE_ENTRY.test(edge.from)).map((edge) => edge.to), edges);
  reach(depth, entryEdges.filter((edge) => OUTSIDE_ENTRY.test(edge.from)).map((edge) => edge.to), edges);

  return depth;
}

function sitemapSites(files: ProjectFiles, routes: string[], framework: Framework): Site[] {
  return framework.sitemapFiles(files).flatMap((file) => {
    const source = files.read(file);
    const paths = [...source.matchAll(/<loc>[^<]*?(\/[^<]*)<\/loc>/g)].map((match) => match[1]);
    const raws = [...paths.map((to) => ({ to, kind: EdgeKind.Link, line: 1, file, text: null })), ...refsOf(file, source)];

    return raws.flatMap((raw) => (resolve(routes, raw.to) ? [{ raw, target: resolve(routes, raw.to)!, via: null }] : []));
  });
}

function outsideSites(files: ProjectFiles, routes: string[]): { payment: Site[]; mail: Site[] } {
  const sites = files.list.flatMap((file) => outsideRefs(file, files.read(file))).flatMap((raw) => (resolve(routes, raw.to) ? [{ raw, mail: raw.mail, target: resolve(routes, raw.to)!, via: null }] : []));

  return { payment: sites.filter((site) => !site.mail), mail: sites.filter((site) => site.mail) };
}

function statesOf(files: ProjectFiles, page: PageSource, sources: string[]): Found {
  const template = sources.map((file) => templateStates(file, files.read(file)));
  const server = page.server.filter((file) => !/\+layout/.test(file)).map((file): Found => ({ states: serverStates(file, files.read(file)), more: 0 }));
  const conventions = page.conventions.map((one): Found => {
    const text = firstText(files.read(one.file));

    return text ? { states: [{ kind: StateKind.Error, text, file: one.file, line: 1 }], more: 0 } : { states: [], more: 1 };
  });
  const merged = mergedStates([...template, ...server, ...conventions]);

  return { states: merged.states.slice(0, STATES_KEPT), more: merged.more + Math.max(0, merged.states.length - STATES_KEPT) };
}

export function buildFlowMap({ project, files, lastLook = null, opened = null, recorded = [], dirty = null }: BuildInput): FlowMapData {
  const framework = FRAMEWORKS[frameworkIdOf(files)];
  if (!framework) {
    return emptyMap(project, MapFramework.Other, 'Feega reads the links of SvelteKit and Next.js projects for now. Other frameworks are not mapped yet.');
  }
  const pages = framework.pages(files);
  const routes = pages.map((page) => page.route);
  const endpoints = framework.endpoints(files);
  const { guards, consumed } = guardsOf(files, framework, routes);
  const refCache = new Map<string, RawRef[]>();
  const fileRefs = (file: string) => cached(refCache, file, () => refsOf(file, files.read(file)).filter((ref) => !consumed.has(`${ref.file}:${ref.line}`)));
  const endpointRefs = (file: string) => fileRefs(file).filter((ref) => ref.kind === EdgeKind.Redirect);
  const componentCache = new Map<string, string[]>();
  const components = (file: string) => cached(componentCache, file, () => componentsOf(files, file));

  const pageSites: { from: string; site: Site }[] = [];
  const own = new Map<string, string[]>();
  const markups = new Map<string, string[]>();
  for (const page of pages) {
    const markup = [page.file, ...components(page.file), ...page.layouts.flatMap((layout) => [layout, ...components(layout)])];
    const sources = [...markup, ...page.server.filter((file) => !/\+layout/.test(file))];
    own.set(page.route, [page.file, ...components(page.file)]);
    markups.set(page.route, [...new Set(markup)]);
    const sites = sitesOf(sources.flatMap(fileRefs), routes, endpoints, endpointRefs).filter((site) => site.target !== page.route);
    sites.forEach((site) => pageSites.push({ from: page.route, site }));
  }

  const edges = new Map<string, MapEdge>();
  for (const { from, site, shared } of collapseShared(pageSites)) {
    addEdge(edges, { ...edgeOf(from, site), shared });
  }
  const pageEdges = [...edges.values()];
  const outside = outsideSites(files, routes);
  const { entries, out } = entriesOf(guards, pages, endpoints, pageEdges, sitemapSites(files, routes, framework), outside.payment, outside.mail, endpointRefs, routes);
  const depth = depthsOf(out, pageEdges);

  const screens: MapScreen[] = pages.map((page) => {
    const sources = own.get(page.route)!;
    const found = statesOf(files, page, sources);
    const reachable = depth.has(page.route);
    const leaves = pageSites.some((one) => one.from === page.route);
    const touched = [...sources, ...page.server];
    const changed = dirty !== null ? touched.some((file) => dirty.includes(file)) : lastLook !== null && touched.some((file) => (files.mtimes[file] ?? 0) > lastLook);
    const marks = [changed ? Mark.Changed : null, opened !== null && !opened.includes(page.route) ? Mark.Unseen : null, reachable && !leaves ? Mark.DeadEnd : null, reachable ? null : Mark.Unreachable].filter((mark): mark is Mark => mark !== null);

    const gate = guards.find((guard) => guard.applies(page));
    const checks = checksOf(files, { file: page.file, server: page.server.filter((file) => !/\+layout/.test(file)), next: framework.id === MapFramework.NextJs, guard: gate ? { file: gate.file, line: gate.line } : null });

    return { route: page.route, title: titleOf(page.route, sources.map((file) => files.read(file))), folder: page.folder, file: page.file, dynamic: page.dynamic, states: found.states, moreStates: found.more, marks, depth: depth.get(page.route) ?? -1, sources: markups.get(page.route)!, gated: gate !== undefined, stamp: Math.max(0, ...[...markups.get(page.route)!, ...followed(files, [page.file, ...page.server]).list].map((file) => Math.round(files.mtimes[file] ?? 0))), cards: cardStatesOf(page.file, files.list, [...sources, ...page.server].map((file) => files.read(file)).join('\n'), checks), checks };
  });

  const all = [...pageEdges, ...out];

  return { project, framework: framework.id, note: null, entries, screens, edges: all, layout: layoutMap(entries, screens, all), recorded, notFound: files.list.find((file) => NOT_FOUND_FILE.test(file)) ?? null };
}

export async function buildFromDisk(root: string, input: Omit<BuildInput, 'files'>): Promise<FlowMapData> {
  return buildFlowMap({ ...input, files: await diskFiles(root) });
}
