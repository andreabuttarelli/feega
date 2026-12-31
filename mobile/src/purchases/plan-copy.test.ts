import { describe, expect, it } from 'vitest';
import { billedOf } from './plan-copy';

describe('plan copy', () => {
  it('says how it is billed', () => {
    expect(billedOf('P1M')).toBe('monthly');
    expect(billedOf(null)).toBe('');
  });
});
