import { Grip, type Resize } from './board-drag';

export const GRIP_AT: Record<Resize, [number, number]> = {
  [Grip.N]: [50, 0],
  [Grip.NE]: [100, 0],
  [Grip.E]: [100, 50],
  [Grip.SE]: [100, 100],
  [Grip.S]: [50, 100],
  [Grip.SW]: [0, 100],
  [Grip.W]: [0, 50],
  [Grip.NW]: [0, 0]
};
