import { describe, expect, it } from 'vitest';
import { SwitchMode } from './editor-mode';
import { placesOf } from './phone-places';

describe('placesOf', () => {
  it('lists the places the bottom bar does not reach, in the order they are shown', () => {
    const places = placesOf([SwitchMode.Design, SwitchMode.Flows, SwitchMode.Boards, SwitchMode.DesignSystem, SwitchMode.Data]);

    expect(places).toEqual([
      { id: SwitchMode.DesignSystem, label: 'components' },
      { id: SwitchMode.Data, label: 'data' }
    ]);
  });

  it('adds the CMS when it is released', () => {
    expect(placesOf([SwitchMode.Design, SwitchMode.Cms]).map((place) => place.label)).toEqual(['cms']);
  });

  it('offers nothing when no mode is shown', () => {
    expect(placesOf([])).toEqual([]);
  });
});
