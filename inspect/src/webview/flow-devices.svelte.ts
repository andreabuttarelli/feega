import type { LoadedFlow } from '../host/flow-record';

export enum DeviceMode {
  Phone = 'phone',
  Desktop = 'desktop'
}

const PHONE_MAX_WIDTH = 600;

export const deviceOfFlow = (flow: LoadedFlow): DeviceMode => (flow.flow.viewport.w <= PHONE_MAX_WIDTH ? DeviceMode.Phone : DeviceMode.Desktop);

export const deviceChoice = $state<{ chosen: DeviceMode | null }>({ chosen: null });

export const deviceModeOf = (chosen: DeviceMode | null, flows: LoadedFlow[]): DeviceMode =>
  chosen ?? (flows.some((f) => deviceOfFlow(f) === DeviceMode.Desktop) || flows.length === 0 ? DeviceMode.Desktop : DeviceMode.Phone);

export const pageCommand = $state<{ play: number; device: { size: string; n: number } | null }>({ play: 0, device: null });
