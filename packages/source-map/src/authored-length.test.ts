import { describe, expect, it } from 'vitest';
import { collectAuthored } from './runtime.js';

const styleRule = (selectorText: string, width: string) => ({ selectorText, cssRules: [], style: { getPropertyValue: (name: string) => (name === 'width' ? width : '') } });

const element = { matches: (selector: string) => selector === '.box', ownerDocument: { defaultView: { matchMedia: () => ({ matches: true }) } } };

describe('collectAuthored', () => {
  it('finds a width in a style rule that also exposes nested rules', () => {
    const found = { width: false, height: false };
    collectAuthored(element, [styleRule('.box', '192px')], found);
    expect(found.width).toBe(true);
  });

  it('finds a width inside a layer', () => {
    const found = { width: false, height: false };
    collectAuthored(element, [{ cssRules: [styleRule('.box', '12rem')] }], found);
    expect(found.width).toBe(true);
  });
});
