import { describe, expect, it } from 'vitest';
import { FULL_RADIUS_PX, fullRadiusText, typedFullRadius } from './radius-view';

describe('radius shown in the field', () => {
  it('rounded-full computes to 33554400 and shows as full', () => {
    expect(fullRadiusText(33554400)).toBe('full');
  });

  it('9999 shows as full', () => {
    expect(fullRadiusText(FULL_RADIUS_PX)).toBe('full');
  });

  it('an ordinary radius shows its number', () => {
    expect(fullRadiusText(12)).toBeNull();
  });

  it('typing full writes 9999px', () => {
    expect(typedFullRadius(' Full ')).toBe('9999px');
  });

  it('typing a number is not full', () => {
    expect(typedFullRadius('12')).toBeNull();
  });
});
