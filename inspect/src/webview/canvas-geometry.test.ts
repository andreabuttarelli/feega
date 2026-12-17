import { describe, expect, it } from 'vitest';
import { PATIENCE_MS, Reveal, retakeNeeded, revealOf, sameGeometry, type Geometry } from './canvas-geometry';

const CALM = { visible: true, moving: false };
const LIVE: Geometry = { width: 1440, height: 900, dpr: 2, scrollY: 0, scheme: 'light' };

describe('two frames at the same geometry', () => {
  it('match when size, pixel ratio, scroll and scheme are the same', () => {
    expect(sameGeometry(LIVE, { ...LIVE })).toBe(true);
  });

  it.each([
    ['width', { width: 390 }],
    ['height', { height: 844 }],
    ['pixel ratio', { dpr: 1 }],
    ['scroll', { scrollY: 120 }],
    ['scheme', { scheme: 'dark' as const }]
  ])('do not match when the %s differs', (_, change) => {
    expect(sameGeometry(LIVE, { ...LIVE, ...change })).toBe(false);
  });

  it('never match a picture whose geometry was not recorded', () => {
    expect(sameGeometry(undefined, LIVE)).toBe(false);
  });
});

describe('when the live frame may replace the picture', () => {
  it('shows at once over a card that has no picture', () => {
    expect(revealOf({ picture: false, snapshot: undefined, live: LIVE, waitedMs: 0, ...CALM })).toBe(Reveal.Now);
  });

  it('shows at once over a picture taken at the same geometry', () => {
    expect(revealOf({ picture: true, snapshot: { ...LIVE }, live: LIVE, waitedMs: 0, ...CALM })).toBe(Reveal.Now);
  });

  it('waits for a refreshed picture when the geometry differs', () => {
    expect(revealOf({ picture: true, snapshot: { ...LIVE, width: 390 }, live: LIVE, waitedMs: 0, ...CALM })).toBe(Reveal.Wait);
  });

  it('shows at once over a picture that predates geometry, which nothing can be checked against', () => {
    expect(revealOf({ picture: true, snapshot: undefined, live: LIVE, waitedMs: 0, ...CALM })).toBe(Reveal.Now);
  });

  it('gives up waiting after the patience runs out', () => {
    expect(revealOf({ picture: true, snapshot: { ...LIVE, width: 390 }, live: LIVE, waitedMs: PATIENCE_MS, ...CALM })).toBe(Reveal.Now);
  });
});

describe('a card the user is looking at while the view moves', () => {
  const SAME = { picture: true, snapshot: { ...LIVE }, live: LIVE, waitedMs: PATIENCE_MS };

  it('keeps its picture, even at the same geometry and past the patience', () => {
    expect(revealOf({ ...SAME, visible: true, moving: true })).toBe(Reveal.Wait);
  });

  it('swaps once the view is still', () => {
    expect(revealOf({ ...SAME, visible: true, moving: false })).toBe(Reveal.Now);
  });

  it('swaps while moving when the card is off screen', () => {
    expect(revealOf({ ...SAME, visible: false, moving: true })).toBe(Reveal.Now);
  });

  it('has no picture to keep, so it shows at once', () => {
    expect(revealOf({ picture: false, snapshot: undefined, live: LIVE, waitedMs: 0, visible: true, moving: true })).toBe(Reveal.Now);
  });
});

describe('when a picture is taken from the live frame', () => {
  it('is taken when the card has no picture yet', () => {
    expect(retakeNeeded(undefined, LIVE)).toBe(true);
  });

  it('is taken when the picture was made at another geometry', () => {
    expect(retakeNeeded({ ...LIVE, width: 390 }, LIVE)).toBe(true);
  });

  it('is not taken when the picture already matches', () => {
    expect(retakeNeeded({ ...LIVE }, LIVE)).toBe(false);
  });
});
