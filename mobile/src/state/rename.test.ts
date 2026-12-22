import { describe, expect, it } from 'vitest';
import { newTitle } from './rename';

describe('newTitle', () => {
  it('trims the text', () => {
    expect(newTitle('Old', '  Pricing  ')).toBe('Pricing');
  });

  it('refuses a blank name', () => {
    expect(newTitle('Old', '   ')).toBeNull();
  });

  it('refuses a name that did not change', () => {
    expect(newTitle('Pricing', ' Pricing ')).toBeNull();
  });

  it('refuses a name longer than the computer takes', () => {
    expect(newTitle('Old', 'x'.repeat(201))).toBeNull();
    expect(newTitle('Old', 'x'.repeat(200))).toHaveLength(200);
  });
});
