export enum ViewStepKind {
  Click = 'click',
  Submit = 'submit',
  Input = 'input',
  Open = 'open',
  Hover = 'hover'
}

export type ViewStep = { kind: ViewStepKind; label: string; src: string | null; name?: string; nth?: number; value?: string; selector?: string; link?: true };

export type InnerScroll = { selector: string; top: number; left: number };

export type ViewState = { route: string; device: string | null; scroll: { top: number; inner: InnerScroll[]; to?: string }; steps: ViewStep[]; variant?: string };

const KINDS = new Set<string>(Object.values(ViewStepKind));

const INDENT = 2;

const ROUTE = /^\/(?!\/)/;

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

const offset = (value: unknown): number => (finite(value) && value > 0 ? Math.round(value) : 0);

const text = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

export const blankView = (route: string, device: string | null): ViewState => ({ route, device, scroll: { top: 0, inner: [] }, steps: [] });

function stepOf(raw: any): ViewStep | null {
  if (!raw || !KINDS.has(raw.kind) || typeof raw.label !== 'string') {
    return null;
  }
  const { name, value, selector } = { name: text(raw.name), value: text(raw.value), selector: text(raw.selector) };

  return { kind: raw.kind, label: raw.label, src: text(raw.src) ?? null, ...(name !== undefined && { name }), ...(finite(raw.nth) && { nth: raw.nth }), ...(value !== undefined && { value }), ...(selector !== undefined && { selector }), ...(raw.link === true && { link: true as const }) };
}

function innerOf(raw: any): InnerScroll[] {
  return (Array.isArray(raw) ? raw : []).flatMap((one) => (typeof one?.selector === 'string' && one.selector !== '' ? [{ selector: one.selector, top: offset(one.top), left: offset(one.left) }] : []));
}

export function parseView(content: string): ViewState | null {
  let raw: any;
  try {
    raw = JSON.parse(content);
  } catch {
    return null;
  }
  if (typeof raw?.route !== 'string' || !ROUTE.test(raw.route)) {
    return null;
  }

  return {
    route: raw.route,
    device: text(raw.device) ?? null,
    scroll: { top: offset(raw.scroll?.top), inner: innerOf(raw.scroll?.inner), ...(typeof raw.scroll?.to === 'string' && raw.scroll.to !== '' && { to: raw.scroll.to }) },
    steps: (Array.isArray(raw.steps) ? raw.steps : []).flatMap((one: unknown) => stepOf(one) ?? []),
    ...(typeof raw.variant === 'string' && raw.variant !== '' && { variant: raw.variant })
  };
}

export const serializeView = (state: ViewState): string => `${JSON.stringify(state, null, INDENT)}\n`;

export const VIEW_DEVICES: Record<string, { w: number; h: number }> = { phone: { w: 390, h: 844 }, tablet: { w: 768, h: 1024 }, laptop: { w: 1280, h: 800 }, desktop: { w: 1440, h: 900 } };

const VERB: Record<ViewStepKind, string> = { [ViewStepKind.Click]: 'Click', [ViewStepKind.Submit]: 'Submit', [ViewStepKind.Input]: 'Type in', [ViewStepKind.Open]: 'Open', [ViewStepKind.Hover]: 'Hover' };

export const labelOfStep = (kind: ViewStepKind, name: string): string => `${VERB[kind]} '${name}'`;
