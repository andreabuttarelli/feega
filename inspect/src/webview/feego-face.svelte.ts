import { DEFAULT_FEEGO, parseFeego, type FeegoLook } from '../../../packages/faces/src';

let look = $state.raw<FeegoLook>(DEFAULT_FEEGO);

export const feegoFace = {
  get look(): FeegoLook {
    return look;
  },
  hear(next: unknown): void {
    look = parseFeego(next);
  }
};
