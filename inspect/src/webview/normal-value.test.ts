import { describe, expect, it } from 'vitest';
import { isNormal } from './normal-value';

describe('isNormal', () => {
  it('is true for a line height or letter spacing the page leaves at normal', () => {
    expect(isNormal('line-height', { 'line-height': 'normal' })).toBe(true);
    expect(isNormal('letter-spacing', { 'letter-spacing': 'normal' })).toBe(true);
  });

  it('is false once a number is set', () => {
    expect(isNormal('line-height', { 'line-height': '24px' })).toBe(false);
    expect(isNormal('letter-spacing', { 'letter-spacing': '-0.5px' })).toBe(false);
  });

  it('is false for rows that have no normal', () => {
    expect(isNormal('width', { width: 'normal' })).toBe(false);
  });

  it('is true when the page sends no value, which is what normal looks like', () => {
    expect(isNormal('line-height', {})).toBe(true);
    expect(isNormal('width', {})).toBe(false);
  });
});
