import { describe, expect, it } from 'vitest';
import { PRESETS, Preset, presetOfCss, presetOfFramer, presetRow } from './motion-presets';

describe('easing presets', () => {
  it('has expo in-out as a cubic bezier', () => {
    expect(presetRow(Preset.ExpoInOut)).toMatchObject({ css: 'cubic-bezier(0.87, 0, 0.13, 1)', framer: '[0.87, 0, 0.13, 1]' });
  });

  it('names a css easing whatever its spacing', () => {
    expect(presetOfCss('cubic-bezier(.87,0,.13,1)')).toBe(Preset.ExpoInOut);
    expect(presetOfCss('ease-out')).toBe(Preset.EaseOut);
    expect(presetOfCss('cubic-bezier(0.1, 0.2, 0.3, 0.4)')).toBeNull();
  });

  it('names a framer easing from a string or an array', () => {
    expect(presetOfFramer('easeInOut')).toBe(Preset.EaseInOut);
    expect(presetOfFramer([0.16, 1, 0.3, 1])).toBe(Preset.ExpoOut);
    expect(presetOfFramer('anticipate')).toBeNull();
  });

  it('has a distinct id and label per row', () => {
    expect(new Set(PRESETS.map((p) => p.id)).size).toBe(PRESETS.length);
    expect(new Set(PRESETS.map((p) => p.label)).size).toBe(PRESETS.length);
  });
});
