import { describe, expect, it } from 'vitest';
import { timeLeft } from './estimate';

const SECOND = 1000;

describe('timeLeft', () => {
  it('says nothing before enough decisions were measured', () => {
    expect(timeLeft([4 * SECOND, 5 * SECOND], 4)).toBeNull();
  });

  it('says nothing when no card is left', () => {
    expect(timeLeft(new Array(10).fill(5 * SECOND), 0)).toBeNull();
  });

  it('rounds up to a minute for a short wait', () => {
    expect(timeLeft(new Array(10).fill(10 * SECOND), 4)).toBe('about a minute');
  });

  it('counts minutes for a long wait', () => {
    expect(timeLeft(new Array(10).fill(30 * SECOND), 8)).toBe('about 4 minutes');
  });

  it('is not pulled by one very slow decision', () => {
    expect(timeLeft([5, 5, 5, 5, 5, 600].map((s) => s * SECOND), 6)).toBe('about a minute');
  });
});
