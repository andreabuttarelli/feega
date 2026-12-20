export enum NavIcon {
  Chart = 'chart',
  Table = 'table',
  Dashboard = 'dashboard',
  Page = 'page',
  Users = 'users',
  Money = 'money',
  Mail = 'mail',
  Star = 'star',
  Bug = 'bug',
  Globe = 'globe'
}

export enum NavTargetKind {
  View = 'view',
  Table = 'table',
  Page = 'page'
}

export type NavTarget = { kind: NavTargetKind; id: string };
export type NavPin = { target: NavTarget; label: string; icon: NavIcon };
export type PageGroup = { title: string; routes: string[] };
export type Nav = { pins: NavPin[]; views: string[]; pages: { order: string[]; groups: PageGroup[] } };
export type Ignored = { at: string; reason: string };
export type ParsedNav = { nav: Nav; ignored: Ignored[] };

export const NAV_FILE = '.feega/nav.json';

export const EMPTY_NAV: Nav = { pins: [], views: [], pages: { order: [], groups: [] } };

type Raw = Record<string, unknown>;

const isRecord = (value: unknown): value is Raw => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null);
const oneOf = (values: string[]) => values.join(', ');
const KINDS = oneOf(Object.values(NavTargetKind));
const ICONS = oneOf(Object.values(NavIcon));

type Parse<T> = { value: T } | { reason: string };

function parsePin(raw: unknown): Parse<NavPin> {
  const target = isRecord(raw) ? raw.target : null;
  if (!isRecord(raw) || !isRecord(target)) {
    return { reason: 'a pin needs a target, a label and an icon' };
  }
  const kind = Object.values(NavTargetKind).find((k) => k === target.kind);
  if (!kind) {
    return { reason: `target.kind must be one of ${KINDS}` };
  }
  const id = text(target.id);
  if (!id) {
    return { reason: 'target.id is required' };
  }
  if (kind === NavTargetKind.Page && !id.startsWith('/')) {
    return { reason: 'a page target is a route and starts with a slash' };
  }
  const label = text(raw.label);
  if (!label) {
    return { reason: 'label is required' };
  }
  const icon = Object.values(NavIcon).find((i) => i === raw.icon);
  if (!icon) {
    return { reason: `icon must be one of ${ICONS}` };
  }

  return { value: { target: { kind, id }, label, icon } };
}

function strings(raw: unknown, at: string, ignored: Ignored[]): string[] {
  if (raw === undefined) {
    return [];
  }
  if (!Array.isArray(raw)) {
    ignored.push({ at, reason: 'must be a list' });

    return [];
  }
  const kept: string[] = [];
  raw.forEach((item, index) => {
    const value = text(item);
    if (!value) {
      return void ignored.push({ at: `${at}[${index}]`, reason: 'must be text' });
    }
    if (kept.includes(value)) {
      return void ignored.push({ at: `${at}[${index}]`, reason: `"${value}" is listed twice` });
    }
    kept.push(value);
  });

  return kept;
}

function parseGroups(raw: unknown, ignored: Ignored[]): PageGroup[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const taken = new Set<string>();
  const groups: PageGroup[] = [];
  raw.forEach((item, index) => {
    const at = `pages.groups[${index}]`;
    const title = isRecord(item) ? text(item.title) : null;
    if (!isRecord(item) || !title) {
      return void ignored.push({ at, reason: 'a group needs a title and routes' });
    }
    const routes = strings(item.routes, `${at}.routes`, ignored).filter((route, i) => {
      if (taken.has(route)) {
        ignored.push({ at: `${at}.routes[${i}]`, reason: `"${route}" is already in another group` });

        return false;
      }

      return true;
    });
    routes.forEach((route) => taken.add(route));
    groups.push({ title, routes });
  });

  return groups;
}

export function parseNav(textual: string): ParsedNav {
  let raw: unknown;
  try {
    raw = JSON.parse(textual);
  } catch {
    return { nav: EMPTY_NAV, ignored: [{ at: 'file', reason: 'The file is not valid JSON' }] };
  }
  if (!isRecord(raw)) {
    return { nav: EMPTY_NAV, ignored: [{ at: 'file', reason: 'The file must hold an object' }] };
  }
  const ignored: Ignored[] = [];
  const pins: NavPin[] = [];
  (Array.isArray(raw.pins) ? raw.pins : []).forEach((item, index) => {
    const at = `pins[${index}]`;
    const parsed = parsePin(item);
    if ('reason' in parsed) {
      return void ignored.push({ at, reason: parsed.reason });
    }
    const { target } = parsed.value;
    if (pins.some((p) => p.target.kind === target.kind && p.target.id === target.id)) {
      return void ignored.push({ at, reason: `${target.kind} "${target.id}" is already pinned` });
    }
    pins.push(parsed.value);
  });
  const pages = isRecord(raw.pages) ? raw.pages : {};

  return { nav: { pins, views: strings(raw.views, 'views', ignored), pages: { order: strings(pages.order, 'pages.order', ignored), groups: parseGroups(pages.groups, ignored) } }, ignored };
}
