import { describe, expect, it } from 'vitest';
import { commitTyped, validColour } from './colour';

describe('a typed colour', () => {
  it.each(['#e11d48', '#E11D48', '#fff', '#e11d4880', 'rgb(1, 2, 3)', 'rgba(1,2,3,0.5)', 'hsl(10 50% 50%)', 'var(--brand)', 'red', 'transparent'])('%s is valid', (raw) => {
    expect(validColour(raw)).toBe(raw.trim());
  });

  it.each(['#e11d48#176d69', '#12345', '#zzz', '', 'e11d48#', 'rgb(', '12px'])('%s is refused', (raw) => {
    expect(validColour(raw)).toBeNull();
  });

  it('trims the text', () => {
    expect(validColour('  #fff ')).toBe('#fff');
  });
});

describe('a typed colour in a field', () => {
  const field = (value: string) => {
    const calls: [string, boolean][] = [];
    return { value, calls, toggleAttribute: (name: string, on: boolean) => calls.push([name, on]) };
  };

  it('is written once and clears the error state', () => {
    const input = field('#e11d48');
    const written: string[] = [];
    commitTyped(input, (css) => written.push(css));

    expect(written).toEqual(['#e11d48']);
    expect(input.calls).toEqual([['aria-invalid', false]]);
  });

  it('is not written when invalid, and the field shows the error', () => {
    const input = field('#e11d48#176d69');
    const written: string[] = [];
    commitTyped(input, (css) => written.push(css));

    expect(written).toEqual([]);
    expect(input.calls).toEqual([['aria-invalid', true]]);
  });
});
