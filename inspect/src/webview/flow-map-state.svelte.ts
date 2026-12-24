import type { FlowMapData } from '../flow-map/types';
import { ToHost } from '../messages';
import { toHost } from './host';

export const flowMapView = $state<{ map: FlowMapData | null; pictures: Record<string, string> }>({ map: null, pictures: {} });

export const flowMapHooks = $state<{ open: (route: string) => void }>({ open: () => undefined });

export const adoptFlowMap = (map: FlowMapData) => {
  flowMapView.map = map;
};

export const askFlowMap = () => toHost({ kind: ToHost.FlowMapShow });

export const mapOpened = (route: string) => {
  toHost({ kind: ToHost.FlowMapOpened, route });
  flowMapHooks.open(route);
};
