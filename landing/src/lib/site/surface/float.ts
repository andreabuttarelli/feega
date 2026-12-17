import type { LogoId } from './logos';

export type Floater = {
  readonly logo: LogoId;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly depth: number;
};

export const FLOAT_SIZE_RANGE = { min: 40, max: 96 } as const;

export const FLOAT_DISTANCE_PX = 10;

export const floatSeconds = (depth: number): number => 6 + depth * 5;

export const floatDelaySeconds = (index: number): number => -((index * 1.7) % 7);

export const floatOpacity = (depth: number): number => 1 - depth * 0.35;
