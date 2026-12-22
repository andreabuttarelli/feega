import { describe, expect, it } from 'vitest';
import { Zone, clockOf } from './credits-clock';

const at = (iso: string) => Date.parse(iso);

describe('the time a machine stays on, said the way the person reads a clock', () => {
  it('is the hour alone when it is later today, in UTC with its label', () => {
    expect(clockOf(at('2026-12-23T15:30:00.000Z'), at('2026-12-23T14:40:00.000Z'), Zone.Utc)).toBe('15:30 UTC');
  });

  it('says tomorrow when the hour falls after midnight', () => {
    expect(clockOf(at('2026-12-24T00:20:00.000Z'), at('2026-12-23T23:40:00.000Z'), Zone.Utc)).toBe('tomorrow at 00:20 UTC');
  });

  it('is the hour alone, with no label, in the local zone', () => {
    const text = clockOf(at('2026-12-23T15:30:00.000Z'), at('2026-12-23T15:00:00.000Z'), Zone.Local);

    expect(text).toMatch(/^(tomorrow at )?\d{2}:\d{2}$/);
  });
});
