import { PageMode } from './page-mode';
import { PageHeight } from './page-height';
import { Size } from './sizes';
import { FlowAudience, type LoadedFlow } from '../host/flow-record';

export enum DeviceMode {
  Phone = 'phone',
  Desktop = 'desktop'
}

const PHONE_MAX_WIDTH = 600;

export const deviceOfFlow = (flow: LoadedFlow): DeviceMode => (flow.flow.viewport.w <= PHONE_MAX_WIDTH ? DeviceMode.Phone : DeviceMode.Desktop);

export const deviceChoice = $state<{ chosen: DeviceMode | null }>({ chosen: null });

export const flowShown = (flow: LoadedFlow, mode: DeviceMode): boolean => flow.flow.audience === FlowAudience.Agent || deviceOfFlow(flow) === mode;

export const deviceModeOf = (chosen: DeviceMode | null, flows: LoadedFlow[]): DeviceMode => {
  if (chosen !== null) {
    return chosen;
  }
  const human = flows.filter((f) => f.flow.audience !== FlowAudience.Agent);
  if (human.length === 0 || human.some((f) => deviceOfFlow(f) === DeviceMode.Desktop)) {
    return DeviceMode.Desktop;
  }

  return DeviceMode.Phone;
};

export const ALL_DEVICES = 'all';

export const pageCommand = $state<{ play: number; device: { size: string; n: number } | null }>({ play: 0, device: null });

export const pageView = $state<{ mode: PageMode; device: Size; custom: number | null; height: PageHeight; bytes: number; area: { w: number; h: number } }>({ mode: PageMode.Canvas, device: Size.Full, custom: null, height: PageHeight.Full, bytes: 0, area: { w: 0, h: 0 } });
