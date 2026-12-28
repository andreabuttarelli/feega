import { describe, expect, it } from 'vitest';
import { tailwindToken } from './tailwind-property';

describe('tailwindToken for sizes', () => {
  it('uses the spacing scale name when the size sits on a step', () => {
    expect(tailwindToken('width', '320px')).toBe('w-80');
    expect(tailwindToken('height', '96px')).toBe('h-24');
    expect(tailwindToken('min-width', '64px')).toBe('min-w-16');
  });

  it('keeps an arbitrary value off the scale', () => {
    expect(tailwindToken('width', '330px')).toBe('w-[330px]');
  });
});
