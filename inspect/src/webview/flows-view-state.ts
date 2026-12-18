import type { CanvasView } from './canvas-view';
import { EXTRA_DEVICES, type Devices } from './flow-layout';
import { Size } from './sizes';
import { parseRuns, type PastRun } from './swarm-runs';

export const FLOWS_VIEW_VERSION = 1;

const EXTRA_SIZES = new Set<string>(EXTRA_DEVICES);

export type FlowsViewState = { v: number; view: CanvasView | null; devices: Devices; open: string[]; navOpen: string[]; externals: string[]; runs: PastRun[]; removed: string[] };

export const emptyFlowsView = (): FlowsViewState => ({ v: FLOWS_VIEW_VERSION, view: null, devices: {}, open: [], navOpen: [], externals: [], runs: [], removed: [] });

const isRecord = (raw: unknown): raw is Record<string, unknown> => typeof raw === 'object' && raw !== null && !Array.isArray(raw);

const stringsOf = (raw: unknown): string[] => (Array.isArray(raw) ? raw.filter((one): one is string => typeof one === 'string') : []);

const finite = (raw: unknown): raw is number => typeof raw === 'number' && Number.isFinite(raw);

function viewOf(raw: unknown): CanvasView | null {
  if (!isRecord(raw) || !finite(raw.scale) || !finite(raw.x) || !finite(raw.y) || raw.scale <= 0) {
    return null;
  }

  return { scale: raw.scale, x: raw.x, y: raw.y };
}

function devicesOf(raw: unknown): Devices {
  if (!isRecord(raw)) {
    return {};
  }
  const kept = Object.entries(raw).map(([route, sizes]) => [route, stringsOf(sizes).filter((size) => EXTRA_SIZES.has(size)) as Size[]] as const);

  return Object.fromEntries(kept.filter(([, sizes]) => sizes.length > 0));
}

export function parseFlowsView(raw: unknown): FlowsViewState {
  if (!isRecord(raw) || raw.v !== FLOWS_VIEW_VERSION) {
    return emptyFlowsView();
  }

  return { v: FLOWS_VIEW_VERSION, view: viewOf(raw.view), devices: devicesOf(raw.devices), open: stringsOf(raw.open), navOpen: stringsOf(raw.navOpen), externals: stringsOf(raw.externals), runs: parseRuns(raw.runs), removed: stringsOf(raw.removed) };
}

export const serializeFlowsView = (state: FlowsViewState): FlowsViewState => parseFlowsView(state);

export function prunedView(state: FlowsViewState, routes: string[]): FlowsViewState {
  if (routes.length === 0) {
    return state;
  }
  const known = new Set(routes);

  return { ...state, open: state.open.filter((route) => known.has(route)), devices: Object.fromEntries(Object.entries(state.devices).filter(([route]) => known.has(route))) };
}
