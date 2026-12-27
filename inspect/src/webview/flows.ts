import type { PageLink, PageRoute } from '../host/page-route';
import { LinkKind } from '../host/route-links';
import { anchorOf } from './flow-anchors';
import type { SnapAnchor } from './canvas-snaps';
import { NOT_FOUND_VALUE } from './pages';
import { matchRoute } from '../route-match';
import type { CanvasFrame } from './canvas-layout';
import { Size } from './sizes';
import { crossOrigin } from './external-pages';
import { OBSTACLE_HEAD, ROUTE_MARGIN, clearRow, roundedPath } from './flow-route';

export type LinkSite = { file: string; line: number; col: number; kind: LinkKind; path: string };

export type NavInfo = { id: string; count: number; expanded: boolean };

export type FlowEdge = { from: string; to: string; link?: LinkSite; links?: LinkSite[]; nav?: NavInfo; tree?: boolean; box?: Rect; count?: number };

export type Point = { x: number; y: number };

export type Rect = { x: number; y: number; w: number; h: number };

export type ArrowLink = { label: string; source: Rect | null };

export enum ArrowMark {
  Scroll = 'scroll'
}

export type Arrow = { key: string; from: Point; to: Point; d: string; heading: Point; dot: Point; source: Rect | null; target: string; nav: NavInfo | null; tree: boolean; count?: number; links: ArrowLink[]; cross?: boolean; anchored?: boolean; mark?: ArrowMark };

export type Anchors = Record<string, SnapAnchor[]>;

export const ARROW_HEAD = 12;
const HEAD_HALF_WIDTH_RATIO = 0.4;
const MIN_REACH = 80;
const MIN_NAV_PAGES = 2;
export const SPINE_GAP = 100;
export const SPINE_RADIUS = 40;
export const TREE_START = 60;
const CHAIN_REACH_MIN = 80;
export const ROW_ENTRY_RISE = 60;
export const ENTRY_INSET = 40;
export const DOT_GAP = 8;
const HOME_ROUTE = '/';
const ERROR_PAGE = new RegExp(`(^|/)(404|500|_error|not-found|${NOT_FOUND_VALUE})$`);
const CARD_SIZE = Size.Desktop;

const targetOf = (pages: PageRoute[], path: string): string | null => {
  const exact = pages.find((page) => page.route === path);
  if (exact) {
    return exact.route;
  }

  return pages.find((page) => page.dynamic && matchRoute(page.route, path))?.route ?? null;
};

const INTERNAL_PAGE = new RegExp(`(^|/)(__feega[-/].*|${NOT_FOUND_VALUE})$`);

export const isInternalRoute = (route: string): boolean => INTERNAL_PAGE.test(route);

export const isErrorPage = (route: string): boolean => ERROR_PAGE.test(route);

type Site = { from: string; to: string; link?: LinkSite };

const siteOf = (from: string, to: string, ref?: PageLink): Site => (ref ? { from, to, link: { file: ref.file, line: ref.line, col: ref.col, kind: ref.kind, path: ref.to } } : { from, to });

const keyOf = (site: Site) => `${site.from}>${site.to}`;

const navIdOf = (link: LinkSite, to: string) => `${link.file}:${link.line}>${to}`;

function sitesOf(pages: PageRoute[]): Site[] {
  const sites: Site[] = [];

  for (const page of pages) {
    const refs: (PageLink | undefined)[] = page.refs ?? (page.links ?? []).map(() => undefined);
    const paths = page.refs ? page.refs.map((r) => r.to) : (page.links ?? []);

    paths.forEach((path, i) => {
      const to = targetOf(pages, path);
      if (to !== null && to !== page.route) {
        sites.push(siteOf(page.route, to, refs[i]));
      }
    });
  }

  return sites;
}

function ownLinks(sites: Site[], shared: Set<string>): Map<string, FlowEdge> {
  const edges = new Map<string, FlowEdge>();
  const counts = new Map<string, number>();
  const placed = new Map<string, LinkSite[]>();

  for (const site of sites) {
    if (site.link && shared.has(navIdOf(site.link, site.to))) {
      continue;
    }
    counts.set(keyOf(site), (counts.get(keyOf(site)) ?? 0) + 1);
    if (site.link) {
      placed.set(keyOf(site), [...(placed.get(keyOf(site)) ?? []), site.link]);
    }
    const kept = edges.get(keyOf(site));
    if (!kept || (kept.link?.kind !== LinkKind.Attribute && site.link?.kind === LinkKind.Attribute)) {
      edges.set(keyOf(site), site);
    }
  }
  for (const [key, count] of counts) {
    if (count > 1) {
      edges.set(key, { ...edges.get(key)!, count, ...(placed.has(key) ? { links: placed.get(key) } : {}) });
    }
  }

  return edges;
}

function sharedLinks(sites: Site[]): Map<string, Site[]> {
  const groups = new Map<string, Site[]>();

  for (const site of sites) {
    if (site.link) {
      const id = navIdOf(site.link, site.to);
      groups.set(id, [...(groups.get(id) ?? []), site]);
    }
  }

  return new Map([...groups].filter(([, group]) => new Set(group.map((site) => site.from)).size >= MIN_NAV_PAGES));
}

export function edgesOf(pages: PageRoute[], expanded: ReadonlySet<string> = new Set()): FlowEdge[] {
  const sites = sitesOf(pages);
  const shared = sharedLinks(sites);
  const edges = ownLinks(sites, new Set(shared.keys()));

  for (const [id, group] of shared) {
    const open = expanded.has(id);
    const first = group.find((site) => site.from === HOME_ROUTE) ?? group[0];
    for (const site of open ? group : [first]) {
      if (!edges.has(keyOf(site))) {
        edges.set(keyOf(site), { ...site, nav: { id, count: group.length, expanded: open } });
      }
    }
  }

  return [...edges.values()];
}

type Side = { point: Point; out: Point };

const sidesOf = (a: CanvasFrame, b: CanvasFrame): { from: Side; to: Side } => {
  const mid = (f: CanvasFrame) => ({ x: f.x + f.width / 2, y: f.y + f.height / 2 });
  const right = (f: CanvasFrame): Side => ({ point: { x: f.x + f.width, y: mid(f).y }, out: { x: 1, y: 0 } });
  const left = (f: CanvasFrame): Side => ({ point: { x: f.x, y: mid(f).y }, out: { x: -1, y: 0 } });
  const bottom = (f: CanvasFrame): Side => ({ point: { x: mid(f).x, y: f.y + f.height }, out: { x: 0, y: 1 } });
  const top = (f: CanvasFrame): Side => ({ point: { x: mid(f).x, y: f.y }, out: { x: 0, y: -1 } });

  if (b.x >= a.x + a.width) {
    return { from: right(a), to: left(b) };
  }
  if (b.x + b.width <= a.x) {
    return { from: left(a), to: right(b) };
  }

  return b.y >= a.y ? { from: bottom(a), to: top(b) } : { from: top(a), to: bottom(b) };
};

const along = (p: Point, dir: Point, by: number): Point => ({ x: p.x + dir.x * by, y: p.y + dir.y * by });

export function headOf(tip: Point, travel: Point, size: number): string {
  const base = along(tip, travel, -size);
  const side = { x: -travel.y, y: travel.x };
  const a = along(base, side, size * HEAD_HALF_WIDTH_RATIO);
  const b = along(base, side, -size * HEAD_HALF_WIDTH_RATIO);

  return `M ${tip.x} ${tip.y} L ${a.x} ${a.y} L ${b.x} ${b.y} Z`;
}

const SCROLL_MARK_LENGTH = 44;

const SCROLL_MARK_WING = 9;

export const scrollMarkPath = (from: Point, scale: number): string => {
  const length = SCROLL_MARK_LENGTH / scale;
  const wing = SCROLL_MARK_WING / scale;
  const tip = { x: from.x, y: from.y + length };

  return `M ${from.x} ${from.y} V ${tip.y} M ${tip.x - wing} ${tip.y - wing} L ${tip.x} ${tip.y} L ${tip.x + wing} ${tip.y - wing}`;
};

export const headPath = (arrow: Pick<Arrow, 'to' | 'heading'>, scale: number): string => headOf(arrow.to, arrow.heading, ARROW_HEAD / scale);

function sourceRect(link: LinkSite | undefined, from: string, card: CanvasFrame, anchors: Anchors): Rect | null {
  const found = link ? anchorOf(link, anchors[from] ?? []) : null;
  if (!found || found.y + found.h / 2 > card.height) {
    return null;
  }

  return { x: card.x + found.x, y: card.y + found.y, w: found.w, h: found.h };
}

const basename = (file: string) => file.slice(file.lastIndexOf('/') + 1);

function linkLabel(link: LinkSite, tag: string | undefined, text: string | undefined): string {
  if (text) {
    return text;
  }

  return tag ? `${tag} ${basename(link.file)}:${link.line}` : `${basename(link.file)}:${link.line}`;
}

function linksOf(edge: FlowEdge, card: CanvasFrame, anchors: Anchors): ArrowLink[] {
  const sites = edge.links ?? (edge.link ? [edge.link] : []);

  return sites.map((link) => {
    const found = link.kind === LinkKind.Attribute ? anchorOf(link, anchors[edge.from] ?? []) : null;

    return { label: linkLabel(link, found?.tag, found?.text), source: sourceRect(link, edge.from, card, anchors) };
  });
}

export function sourcesOf(arrow: Arrow): Rect[] {
  const boxes = arrow.links.map((link) => link.source).filter((box): box is Rect => box !== null);

  return boxes.length > 0 ? boxes : arrow.source ? [arrow.source] : [];
}

function fromElement(rect: Rect, side: Side): Side {
  const out = side.out.x === 0 ? { x: 1, y: 0 } : side.out;

  return { point: { x: (out.x > 0 ? rect.x + rect.w : rect.x) + out.x * DOT_GAP, y: rect.y + rect.h / 2 }, out };
}

const cardId = (f: CanvasFrame) => (f.variant ? f.key : f.route);

function boxOnCard(box: Rect | undefined, card: CanvasFrame): Rect | null {
  if (!box || box.y + box.h / 2 > card.height) {
    return null;
  }

  return { x: card.x + box.x, y: card.y + box.y, w: box.w, h: box.h };
}

export function spinePath(start: Point, end: Point, spineX: number, radius: number): string {
  const r = Math.min(radius, (end.y - start.y) / 2, start.x - spineX);

  return `M ${start.x} ${start.y} H ${spineX + r} Q ${spineX} ${start.y} ${spineX} ${start.y + r} V ${end.y - r} Q ${spineX} ${end.y} ${spineX + r} ${end.y} H ${end.x}`;
}

export function railPath(start: Point, end: Point, railX: number, radius: number): string {
  const down = end.y >= start.y ? 1 : -1;
  const r = Math.min(radius, Math.abs(end.y - start.y) / 2, railX - start.x, railX - end.x);

  return `M ${start.x} ${start.y} H ${railX - r} Q ${railX} ${start.y} ${railX} ${start.y + down * r} V ${end.y - down * r} Q ${railX} ${end.y} ${railX - r} ${end.y} H ${end.x}`;
}

function chainArrow(edge: FlowEdge, a: CanvasFrame, b: CanvasFrame): Arrow {
  const source = boxOnCard(edge.box, a);
  const start = source ? { x: source.x + source.w + DOT_GAP, y: source.y + source.h / 2 } : { x: a.x + a.width, y: a.y + a.height / 2 };
  const end = { x: b.x, y: b.y + b.height / 2 };
  const reach = Math.max(CHAIN_REACH_MIN, (end.x - start.x) / 2);

  return { key: `${edge.from}>${edge.to}`, from: start, to: end, d: `M ${start.x} ${start.y} C ${start.x + reach} ${start.y} ${end.x - reach} ${end.y} ${end.x} ${end.y}`, heading: { x: 1, y: 0 }, dot: start, source, target: edge.to, nav: null, tree: true, links: [] };
}

function rowEntryArrow(edge: FlowEdge, source: Rect, a: CanvasFrame, b: CanvasFrame): Arrow {
  const start = { x: source.x + source.w + DOT_GAP, y: source.y + source.h / 2 };
  const end = { x: b.x + b.width - ENTRY_INSET, y: b.y };
  const spine = a.x + a.width + SPINE_GAP;
  const rise = b.y - ROW_ENTRY_RISE;
  const r = SPINE_RADIUS;
  const d = `M ${start.x} ${start.y} H ${spine - r} Q ${spine} ${start.y} ${spine} ${start.y + r} V ${rise - r} Q ${spine} ${rise} ${spine - r} ${rise} H ${end.x + r} Q ${end.x} ${rise} ${end.x} ${rise + r} V ${end.y}`;

  return { key: `${edge.from}>${edge.to}`, from: start, to: end, d, heading: { x: 0, y: 1 }, dot: start, source, target: edge.to, nav: null, tree: true, links: [] };
}

const RAIL_GAP = 60;
const RAIL_LANE = 14;
const RAIL_LANES = 5;

function railArrow(edge: FlowEdge, a: CanvasFrame, b: CanvasFrame, anchors: Anchors, lane: number): Arrow {
  const source = sourceRect(edge.link, edge.from, a, anchors);
  const out = { x: 1, y: 0 };
  const start = source ? fromElement(source, { point: { x: 0, y: 0 }, out }).point : { x: a.x + a.width, y: a.y + a.height / 2 };
  const end = { x: b.x + b.width, y: b.y + b.height / 2 };
  const railX = Math.max(a.x + a.width, b.x + b.width) + RAIL_GAP + (lane % RAIL_LANES) * RAIL_LANE;

  return { key: `${edge.from}>${edge.to}`, from: start, to: end, d: railPath(start, end, railX, SPINE_RADIUS), heading: { x: -1, y: 0 }, dot: start, source, target: edge.to, nav: edge.nav ?? null, tree: false, count: edge.count, links: linksOf(edge, a, anchors) };
}

function treeArrow(edge: FlowEdge, a: CanvasFrame, b: CanvasFrame): Arrow {
  if (a.variant) {
    return chainArrow(edge, a, b);
  }
  const source = boxOnCard(edge.box, a);
  if (source) {
    return rowEntryArrow(edge, source, a, b);
  }
  const start = { x: a.x, y: a.y + a.height - TREE_START };
  const end = { x: b.x, y: b.y + b.height / 2 };

  return { key: `${edge.from}>${edge.to}`, from: start, to: end, d: spinePath(start, end, Math.min(a.x, b.x) - SPINE_GAP, SPINE_RADIUS), heading: { x: 1, y: 0 }, dot: start, source, target: edge.to, nav: null, tree: true, links: [] };
}

export type NavLabel = { x: number; y: number; text: string; key?: string };

export function countLabelsOf(arrows: Arrow[]): NavLabel[] {
  return arrows.filter((arrow) => !arrow.nav && (arrow.count ?? 1) > 1).map((arrow) => ({ key: arrow.key, x: arrow.dot.x, y: arrow.dot.y, text: `×${arrow.count}` }));
}

export function navLabelsOf(arrows: Arrow[]): NavLabel[] {
  const groups = new Map<string, Arrow[]>();

  for (const arrow of arrows) {
    if (arrow.nav) {
      const page = arrow.key.split('>')[0];
      groups.set(page, [...(groups.get(page) ?? []), arrow]);
    }
  }

  return [...groups.values()].map((group) => ({ x: Math.min(...group.map((a) => a.dot.x)), y: Math.min(...group.map((a) => a.dot.y)), text: `nav ×${Math.max(...group.map((a) => a.nav!.count))}` }));
}

const GUTTER_STEP = 80;

type Run = { from: Side; to: Side; source: Rect | null };

function crossArrow(edge: FlowEdge, run: Run, cards: Rect[], links: ArrowLink[]): Arrow {
  const { from, to, source } = run;
  const start = from.point;
  const end = to.point;
  const exitX = start.x + from.out.x * GUTTER_STEP;
  const entryX = end.x + to.out.x * GUTTER_STEP;
  const between = cards.filter((card) => card.x < Math.max(exitX, entryX) && card.x + card.w > Math.min(exitX, entryX));
  const travelY = clearRow(between, start.y, ROUTE_MARGIN);
  const points = [start, { x: exitX, y: start.y }, { x: exitX, y: travelY }, { x: entryX, y: travelY }, { x: entryX, y: end.y }, end];

  return { key: `${edge.from}>${edge.to}`, from: start, to: end, d: roundedPath(points, SPINE_RADIUS), heading: { x: -to.out.x, y: 0 }, dot: start, source, target: edge.to, nav: edge.nav ?? null, tree: false, count: edge.count, links };
}

export function arrowsOf(edges: FlowEdge[], frames: CanvasFrame[], anchors: Anchors = {}, entryTop: ReadonlySet<string> = new Set()): Arrow[] {
  const cards = new Map(frames.filter((f) => f.variant || f.size === CARD_SIZE).map((f) => [cardId(f), f]));
  const arrows: Arrow[] = [];
  let lane = 0;

  for (const edge of edges) {
    const a = cards.get(edge.from);
    const b = cards.get(edge.to);
    if (!a || !b) {
      continue;
    }
    if (edge.tree) {
      arrows.push(treeArrow(edge, a, b));
      continue;
    }
    const sides = sidesOf(a, b);
    if (sides.from.out.x === 0) {
      arrows.push(railArrow(edge, a, b, anchors, lane++));
      continue;
    }
    if (entryTop.has(edge.to) && sides.to.out.x !== 0) {
      sides.to.point = { x: sides.to.point.x, y: b.y + ENTRY_INSET };
    }
    const source = sourceRect(edge.link, edge.from, a, anchors);
    const from = source ? fromElement(source, sides.from) : sides.from;
    const obstacles = frames.filter((f) => f.route !== a.route && f.route !== b.route).map((f) => ({ x: f.x, y: f.y - OBSTACLE_HEAD, w: f.width, h: f.height + OBSTACLE_HEAD }));

    arrows.push(crossArrow(edge, { from, to: sides.to, source }, obstacles, linksOf(edge, a, anchors)));
  }

  return arrows.map((arrow) => (crossOrigin(arrow.key.split('>')[0], arrow.target) ? { ...arrow, cross: true } : arrow));
}
