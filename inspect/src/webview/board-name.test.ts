import { describe, expect, it } from 'vitest';
import { distinctName, docName, withoutPlaceholder } from './board-name';

describe('docName', () => {
  it('uses the first heading', () => {
    expect(docName('# Pricing brief\n\n- three plans')).toBe('Pricing brief');
  });

  it('skips the placeholder heading once the person wrote their own', () => {
    expect(docName('# Untitled\n\n# Pricing brief\n\n- three plans')).toBe('Pricing brief');
    expect(docName('# Untitled\n\nPricing brief')).toBe('Pricing brief');
  });

  it('keeps Untitled while nothing else is written', () => {
    expect(docName('# Untitled\n\n')).toBe('Untitled');
  });

  it('falls back to Doc for an empty doc', () => {
    expect(docName('')).toBe('Doc');
  });
});

describe('distinctName', () => {
  it('keeps a name nobody else has', () => {
    expect(distinctName('Pricing · desktop', ['Home · phone'])).toBe('Pricing · desktop');
  });

  it('numbers the second and third identical names', () => {
    expect(distinctName('Pricing · desktop', ['Pricing · desktop'])).toBe('Pricing · desktop 2');
    expect(distinctName('Pricing · desktop', ['Pricing · desktop', 'Pricing · desktop 2'])).toBe('Pricing · desktop 3');
  });
});

describe('withoutPlaceholder', () => {
  it('drops the Untitled heading once the person wrote their own', () => {
    expect(withoutPlaceholder('# Untitled\n\n# Pricing brief\n\n- three plans')).toBe('# Pricing brief\n\n- three plans');
    expect(withoutPlaceholder('# Untitled\n\nPricing brief')).toBe('Pricing brief');
  });

  it('keeps it while nothing else is written', () => {
    expect(withoutPlaceholder('# Untitled\n\n')).toBe('# Untitled\n\n');
  });

  it('leaves a doc the person titled Untitled on purpose, with its text, alone when it is not first', () => {
    expect(withoutPlaceholder('# Plan\n\n# Untitled')).toBe('# Plan\n\n# Untitled');
  });
});
