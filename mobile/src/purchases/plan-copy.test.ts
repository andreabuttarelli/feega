import { describe, expect, it } from 'vitest';
import { billedOf, multipleOf, ticksOf } from './plan-copy';

describe('plan copy', () => {
  it('works the multiple out from the credits', () => {
    expect(multipleOf(3250, 1300)).toBe('2.5x');
    expect(multipleOf(6500, 1300)).toBe('5x');
    expect(multipleOf(3100, 1300)).toBe('2.5x');
  });

  it('opens Medium and Large with what Small has, with the multiple', () => {
    expect(ticksOf({ index: 1, credits: 3250, baseCredits: 1300, trialHours: null })[0]).toBe('2.5x the credits of Small');
    expect(ticksOf({ index: 0, credits: 1300, baseCredits: 1300, trialHours: null })[0]).toBe('Agents work with your computer off');
  });

  it('adds the trial tick only with a trial', () => {
    expect(ticksOf({ index: 0, credits: 1300, baseCredits: 1300, trialHours: 15 })).toHaveLength(4);
    expect(ticksOf({ index: 0, credits: 1300, baseCredits: 1300, trialHours: null })).toHaveLength(3);
  });

  it('keeps the ticks when the server gave no figures', () => {
    expect(ticksOf({ index: 2, credits: null, baseCredits: null, trialHours: null })).toHaveLength(3);
  });

  it('says how it is billed', () => {
    expect(billedOf('P1M')).toBe('monthly');
    expect(billedOf(null)).toBe('');
  });
});
