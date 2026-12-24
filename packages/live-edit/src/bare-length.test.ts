import { describe, expect, it } from 'vitest';
import { bareLength } from './bare-length';

describe('bareLength', () => {
  it('names a length property written without a unit', () => {
    expect(bareLength({ 'font-size': '33' })).toBe('font-size');
    expect(bareLength({ padding: '20' })).toBe('padding');
    expect(bareLength({ 'border-radius': '14.5' })).toBe('border-radius');
    expect(bareLength({ 'padding-left': '4', color: 'red' })).toBe('padding-left');
  });

  it('accepts lengths with a unit, zero and unitless properties', () => {
    expect(bareLength({ 'font-size': '33px', padding: '0', margin: '1.5rem', width: 'auto' })).toBeNull();
    expect(bareLength({ 'line-height': '1.4', opacity: '0.5', 'font-weight': '700', 'z-index': '3' })).toBeNull();
    expect(bareLength(undefined)).toBeNull();
  });
});
