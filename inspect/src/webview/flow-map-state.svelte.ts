import type { Snap, SnapJob } from './canvas-snaps';
import type { FlowMapData } from '../flow-map/types';
import { ToHost, type SignInView } from '../messages';
import { toHost } from './host';

export const flowMapView = $state<{ map: FlowMapData | null; pictures: Record<string, string>; sign: SignInView | null; changed: number }>({ map: null, pictures: {}, sign: null, changed: 0 });

export type SnapCapture = (job: SnapJob, signal: AbortSignal) => Promise<Snap | null>;

export const flowMapHooks = $state<{ open: (route: string) => void; ask: (route: string, about?: string) => void; capture: SnapCapture | null; targetOf: (route: string) => string | null; signIn: () => void }>({ open: () => undefined, ask: () => undefined, capture: null, targetOf: (route) => route, signIn: () => undefined });

export const adoptFlowMap = (map: FlowMapData) => {
  flowMapView.map = map;
};

export const askFlowMap = () => toHost({ kind: ToHost.FlowMapShow });

export const mapOpened = (route: string) => {
  toHost({ kind: ToHost.FlowMapOpened, route });
  flowMapHooks.open(route);
};
