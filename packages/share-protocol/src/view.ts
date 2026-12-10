export enum ViewKind {
  Page = 'page',
  Component = 'component',
  PagesCanvas = 'pages-canvas',
  ComponentsCanvas = 'components-canvas'
}

export type ViewComponent = { name: string; file: string };

export type ViewState = { route: string; kind: ViewKind; component?: ViewComponent; size?: string; width?: number; scheme?: string; theme?: string };

const SCHEMES = ['light', 'dark', 'device'];
const MAX_TEXT = 300;
const MIN_WIDTH = 100;
const MAX_WIDTH = 10_000;
const LOCAL_PATH = /^([/\\]|[a-zA-Z]:)/;
const PARENT_SEGMENT = /(^|[/\\])\.\.([/\\]|$)/;

type Raw = Record<string, unknown>;

const text = (value: unknown): string | undefined => (typeof value === 'string' && value.length > 0 && value.length <= MAX_TEXT ? value : undefined);

const isRoute = (value: unknown): value is string => typeof value === 'string' && value.length <= MAX_TEXT && value.startsWith('/') && !value.startsWith('//');

function componentOf(value: unknown): ViewComponent | undefined {
  const raw = value as Raw | null;
  const name = text(raw?.name);
  const file = text(raw?.file);
  return name && file && !LOCAL_PATH.test(file) && !PARENT_SEGMENT.test(file) ? { name, file } : undefined;
}

const widthOf = (value: unknown) => (typeof value === 'number' && value >= MIN_WIDTH && value <= MAX_WIDTH ? Math.round(value) : undefined);

export function viewOf(value: unknown): ViewState | null {
  const raw = value as Raw | null;
  if (!raw || typeof raw !== 'object' || !isRoute(raw.route) || !Object.values(ViewKind).includes(raw.kind as ViewKind)) {
    return null;
  }
  const scheme = SCHEMES.includes(raw.scheme as string) ? (raw.scheme as string) : undefined;
  const optional = { component: componentOf(raw.component), size: text(raw.size), width: widthOf(raw.width), scheme, theme: text(raw.theme) };
  const kept = Object.entries(optional).filter(([, v]) => v !== undefined);

  return { route: raw.route, kind: raw.kind as ViewKind, ...Object.fromEntries(kept) };
}

export const sameView = (a: ViewState | undefined, b: ViewState | undefined) => JSON.stringify(a) === JSON.stringify(b);
