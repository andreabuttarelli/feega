import { describe, expect, it } from 'vitest';
import { revealTab } from './tab-scroll';

const box = (left: number, right: number) => ({ getBoundingClientRect: () => ({ left, right }) });

const stripAt = (scrollLeft: number) => ({ ...box(100, 300), scrollLeft });

const tabAt = (left: number, right: number) => ({
  ...box(left, right),
  scrollIntoView: () => {
    throw new Error('scrollIntoView also scrolls the page around the strip');
  }
});

describe('showing the active tab', () => {
  it('scrolls the strip to a tab past its end', () => {
    const strip = stripAt(0);

    revealTab(strip, tabAt(280, 360));

    expect(strip.scrollLeft).toBe(60);
  });

  it('scrolls the strip back to a tab before its start', () => {
    const strip = stripAt(90);

    revealTab(strip, tabAt(70, 150));

    expect(strip.scrollLeft).toBe(60);
  });

  it('leaves a visible tab where it is', () => {
    const strip = stripAt(40);

    revealTab(strip, tabAt(120, 200));

    expect(strip.scrollLeft).toBe(40);
  });
});
