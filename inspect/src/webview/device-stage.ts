import { SIZES, Size, type Fit } from './sizes';

export enum Immersion {
  Off = 'off',
  On = 'on'
}

export type Stage = { w: number; h: number };

export type DeviceStage = { width: number; scale: number; left: number; fit: Fit };

export function stageOf(device: Size, custom: number | null, stage: Stage, immersion: Immersion): DeviceStage {
  const fixed = immersion === Immersion.On ? null : device === Size.Custom ? custom : SIZES[device].width;
  const width = fixed ?? stage.w;
  const scale = fixed !== null && stage.w > 0 ? Math.min(1, stage.w / fixed) : 1;

  return { width, scale, left: Math.max(0, (stage.w - width * scale) / 2), fit: { width: Math.round(width), height: Math.round(stage.h), scale } };
}
