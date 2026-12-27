import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LAYERS_DEFAULT_PX, LAYERS_MIN_PX, clampLayers, savedLayersWidth, saveLayersWidth } from './layers-width';

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value) });
});

describe('the layers panel width', () => {
  it('never goes under the minimum nor over half of the canvas', () => {
    expect(clampLayers(50, 1000)).toBe(LAYERS_MIN_PX);
    expect(clampLayers(900, 1000)).toBe(500);
    expect(clampLayers(900, 3000)).toBe(720);
  });

  it('is remembered, and falls back to the default when nothing was kept', () => {
    expect(savedLayersWidth()).toBe(LAYERS_DEFAULT_PX);
    saveLayersWidth(400);
    expect(savedLayersWidth()).toBe(400);
  });
});
