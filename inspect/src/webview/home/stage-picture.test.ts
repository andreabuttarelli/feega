import { expect, it } from 'vitest';
import { spotIn } from './stage-picture';

const STAGE = { left: 100, top: 50, right: 900, bottom: 850 };

it('takes the card with its label, measured from the stage', () => {
  expect(spotIn(STAGE, { left: 140, top: 200, right: 840, bottom: 640 })).toEqual({ x: 40, y: 124, w: 700, h: 466, left: 140, top: 174 });
});

it('cuts what the stage does not show and skips a sliver', () => {
  expect(spotIn(STAGE, { left: 800, top: 200, right: 1200, bottom: 900 })).toMatchObject({ x: 700, w: 100, h: 676 });
  expect(spotIn(STAGE, { left: 890, top: 200, right: 1200, bottom: 640 })).toBeNull();
});
