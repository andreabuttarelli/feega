import type { LoadedFlow } from '../host/flow-record';

export enum DeviceMode {
  Phone = 'phone',
  Desktop = 'desktop'
}

const PHONE_MAX_WIDTH = 600;

export const deviceOfFlow = (flow: LoadedFlow): DeviceMode => (flow.flow.viewport.w <= PHONE_MAX_WIDTH ? DeviceMode.Phone : DeviceMode.Desktop);
