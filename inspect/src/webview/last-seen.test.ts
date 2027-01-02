import { describe, expect, it } from 'vitest';
import { lastSeenOf } from './last-seen';

const NOW = Date.parse('2027-01-02T12:00:00.000Z');
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();

describe('when a computer was last seen', () => {
  it.each([
    [ago(0), 'off, last seen just now'],
    [ago(5), 'off, last seen 5 min ago'],
    [ago(60), 'off, last seen 1 hour ago'],
    [ago(60 * 5), 'off, last seen 5 hours ago'],
    [ago(60 * 24), 'off, last seen 1 day ago'],
    [ago(60 * 24 * 40), 'off, last seen 40 days ago'],
    [null, 'off'],
    ['nonsense', 'off']
  ])('says %s as %s', (at, said) => {
    expect(lastSeenOf(at, NOW)).toBe(said);
  });
});
