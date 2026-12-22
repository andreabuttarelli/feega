import { describe, expect, it } from 'vitest';
import { Immersion, stageOf } from './device-stage';
import { Size } from './sizes';

const STAGE = { w: 1200, h: 700 };

describe('device stage', () => {
  it('fills the stage in Full size', () => {
    expect(stageOf(Size.Full, null, STAGE, Immersion.Off)).toEqual({ width: 1200, scale: 1, left: 0, fit: { width: 1200, height: 700, scale: 1 } });
  });

  it('centres a device at its width, as tall as the stage', () => {
    expect(stageOf(Size.Phone, null, STAGE, Immersion.Off)).toEqual({ width: 390, scale: 1, left: 405, fit: { width: 390, height: 700, scale: 1 } });
  });

  it('scales a device wider than the stage down to fit', () => {
    const box = stageOf(Size.Desktop, null, { w: 720, h: 700 }, Immersion.Off);

    expect(box).toMatchObject({ width: 1440, scale: 0.5, left: 0 });
    expect(box.fit).toEqual({ width: 1440, height: 700, scale: 0.5 });
  });

  it('uses the custom width, and fills when there is none', () => {
    expect(stageOf(Size.Custom, 600, STAGE, Immersion.Off).width).toBe(600);
    expect(stageOf(Size.Custom, null, STAGE, Immersion.Off).width).toBe(1200);
  });

  it('fills the stage in full screen whatever the device', () => {
    expect(stageOf(Size.Phone, null, STAGE, Immersion.On).width).toBe(1200);
  });
});
