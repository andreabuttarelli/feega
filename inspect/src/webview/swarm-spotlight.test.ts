import { describe, expect, it } from 'vitest';
import { HOLD_MS, spotlight } from './swarm-spotlight';

describe('who the camera follows', () => {
  it('gives the camera to the first persona that asks', () => {
    const light = spotlight();

    expect(light.claim('ada', 0, ['ada', 'bo'])).toBe(true);
    expect(light.claim('bo', 100, ['ada', 'bo'])).toBe(false);
  });

  it('keeps the camera on the holder while it is within its hold', () => {
    const light = spotlight();
    light.claim('ada', 0, ['ada', 'bo']);

    expect(light.claim('ada', HOLD_MS - 1, ['ada', 'bo'])).toBe(true);
    expect(light.claim('bo', HOLD_MS - 1, ['ada', 'bo'])).toBe(false);
  });

  it('cuts to another persona once the hold is over', () => {
    const light = spotlight();
    light.claim('ada', 0, ['ada', 'bo']);

    expect(light.claim('bo', HOLD_MS, ['ada', 'bo'])).toBe(true);
    expect(light.claim('ada', HOLD_MS + 10, ['ada', 'bo'])).toBe(false);
  });

  it('cuts at once when the holder is no longer active', () => {
    const light = spotlight();
    light.claim('ada', 0, ['ada', 'bo']);

    expect(light.claim('bo', 10, ['bo'])).toBe(true);
  });
});
