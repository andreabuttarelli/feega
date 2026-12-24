import { describe, expect, it } from 'vitest';
import { SwitchMode } from './editor-mode';
import { NavTab } from './phone';
import { barTabOf, headOf, placesOf } from './phone-places';

describe('placesOf', () => {
  it('lists the places the bottom bar does not reach, in the order they are shown', () => {
    const places = placesOf([SwitchMode.Design, SwitchMode.Flows, SwitchMode.Boards, SwitchMode.DesignSystem, SwitchMode.Data]);

    expect(places).toEqual([
      { id: SwitchMode.DesignSystem, label: 'design system' },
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

describe('headOf', () => {
  it('names the place the phone is on', () => {
    expect(headOf(SwitchMode.DesignSystem, 'home')).toBe('design system');
    expect(headOf(SwitchMode.Data, 'home')).toBe('data');
    expect(headOf(SwitchMode.Changes, 'home')).toBe('changes');
  });

  it('keeps the page, flow or board name in the modes the bar reaches', () => {
    expect(headOf(SwitchMode.Design, 'pricing')).toBe('pricing');
    expect(headOf(SwitchMode.Boards, 'Ideas')).toBe('Ideas');
    expect(headOf(SwitchMode.Flows, 'signup')).toBe('signup');
  });
});

describe('barTabOf', () => {
  it('lights only more on a place the bar does not reach', () => {
    expect(barTabOf(SwitchMode.DesignSystem, NavTab.Pages)).toBe(NavTab.More);
    expect(barTabOf(SwitchMode.Data, NavTab.Boards)).toBe(NavTab.More);
    expect(barTabOf(SwitchMode.Cms, NavTab.Pages)).toBe(NavTab.More);
  });

  it('keeps the tab of a mode the bar reaches', () => {
    expect(barTabOf(SwitchMode.Design, NavTab.Pages)).toBe(NavTab.Pages);
    expect(barTabOf(SwitchMode.Boards, NavTab.Boards)).toBe(NavTab.Boards);
  });
});
