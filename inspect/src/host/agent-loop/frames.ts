import { DEVICES, Device } from '@feega/properties-panel/devices';

export type Frame = { width: number; height: number };

export const FRAMES: Record<Device, Frame> = {
  [Device.Desktop]: { width: DEVICES[Device.Desktop].width, height: 900 },
  [Device.Tablet]: { width: DEVICES[Device.Tablet].width, height: 1024 },
  [Device.Phone]: { width: DEVICES[Device.Phone].width, height: 844 }
};

export { Device };
