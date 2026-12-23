import { describe, expect, it } from 'vitest';
import { Height, Pull, heightAfterPull, keyboardOf, sheetPx } from './phone-feego';

describe('keyboardOf', () => {
  it('is what the visual viewport lost at the bottom', () => {
    expect(keyboardOf({ layout: 844, visual: 508, offsetTop: 0 })).toBe(336);
  });

  it('is nothing when the layout shrank with the keyboard', () => {
    expect(keyboardOf({ layout: 508, visual: 508, offsetTop: 0 })).toBe(0);
  });

  it('does not count the page the browser scrolled up', () => {
    expect(keyboardOf({ layout: 844, visual: 508, offsetTop: 40 })).toBe(296);
  });
});

describe('sheetPx', () => {
  it('full takes the whole screen', () => {
    expect(sheetPx({ height: Height.Full, visual: 844 })).toBe(844);
  });

  it('full stays above the keyboard', () => {
    expect(sheetPx({ height: Height.Full, visual: 508 })).toBe(508);
  });

  it('the strip is a short band at the bottom', () => {
    expect(sheetPx({ height: Height.Strip, visual: 844 })).toBe(176);
  });

  it('the strip never outgrows what is visible', () => {
    expect(sheetPx({ height: Height.Strip, visual: 120 })).toBe(120);
  });
});

describe('heightAfterPull', () => {
  it('a long pull down from full closes it', () => {
    expect(heightAfterPull(Height.Full, 120)).toBe(Pull.Close);
  });

  it('a long pull down from the strip closes it', () => {
    expect(heightAfterPull(Height.Strip, 120)).toBe(Pull.Close);
  });

  it('a long pull up from the strip brings back full', () => {
    expect(heightAfterPull(Height.Strip, -120)).toBe(Pull.Full);
  });

  it('a tap on the strip brings back full', () => {
    expect(heightAfterPull(Height.Strip, 2)).toBe(Pull.Full);
  });

  it('a tap on full stays', () => {
    expect(heightAfterPull(Height.Full, 2)).toBe(Pull.Stay);
  });

  it('a short pull stays where it is', () => {
    expect(heightAfterPull(Height.Full, 30)).toBe(Pull.Stay);
    expect(heightAfterPull(Height.Full, -30)).toBe(Pull.Stay);
  });
});
