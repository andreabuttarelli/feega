import { describe, expect, it } from 'vitest';
import { fadesOf, revealTab } from './tab-scroll';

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

describe('the soft fades at the ends of the tab track', () => {
  const view = { left: 100, right: 500 };

  it('fades only the side that hides something', () => {
    expect(fadesOf({ scrollLeft: 0, clientWidth: 400, scrollWidth: 900 }, view, null, 32)).toEqual({ start: 0, end: 32 });
  });

  it('never covers the open tab', () => {
    expect(fadesOf({ scrollLeft: 200, clientWidth: 400, scrollWidth: 900 }, view, { left: 100, right: 490 }, 32)).toEqual({ start: 0, end: 10 });
  });
});
