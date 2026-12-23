import { describe, expect, it } from 'vitest';
import { countdownOf, seenLine } from './phone-view';

const NOW = Date.parse('2026-12-23T12:00:00Z');

describe('the code countdown', () => {
  it.each([
    [102_000, '1:42'],
    [120_000, '2:00'],
    [9_000, '0:09'],
    [0, '0:00'],
    [-500, '0:00']
  ])('shows %i ms as %s', (left, text) => expect(countdownOf(left)).toBe(text));
});

describe('when a phone was last seen', () => {
  it('says connected now for a phone used in the last two minutes', () => {
    expect(seenLine(NOW - 30_000, NOW)).toEqual({ live: true, text: 'connected now' });
  });

  it('says how long ago for an older phone', () => {
    expect(seenLine(NOW - 3 * 3_600_000, NOW)).toEqual({ live: false, text: 'seen 3 h ago' });
    expect(seenLine(NOW - 10 * 60_000, NOW)).toEqual({ live: false, text: 'seen 10 min ago' });
  });

  it('says so for a phone that never connected after it was added', () => {
    expect(seenLine(null, NOW)).toEqual({ live: false, text: 'added, not used yet' });
  });
});
