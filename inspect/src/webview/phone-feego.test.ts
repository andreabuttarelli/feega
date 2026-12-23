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
  it('low leaves the page visible above it', () => {
    expect(sheetPx({ height: Height.Low, visual: 844, top: 52 })).toBe(560);
  });

  it('tall fills what is below the top bar', () => {
    expect(sheetPx({ height: Height.Tall, visual: 844, top: 52 })).toBe(792);
  });

  it('never goes above the keyboard', () => {
    expect(sheetPx({ height: Height.Low, visual: 508, top: 52 })).toBe(456);
  });
});

describe('heightAfterPull', () => {
  it('a long pull up from low makes it tall', () => {
    expect(heightAfterPull(Height.Low, -120)).toBe(Pull.Tall);
  });

  it('a long pull down from tall makes it low', () => {
    expect(heightAfterPull(Height.Tall, 120)).toBe(Pull.Low);
  });

  it('a long pull down from low closes it', () => {
    expect(heightAfterPull(Height.Low, 120)).toBe(Pull.Close);
  });

  it('a short pull stays where it is', () => {
    expect(heightAfterPull(Height.Low, 30)).toBe(Pull.Stay);
    expect(heightAfterPull(Height.Tall, -30)).toBe(Pull.Stay);
  });

  it('a pull up from tall stays tall', () => {
    expect(heightAfterPull(Height.Tall, -200)).toBe(Pull.Stay);
  });
});
