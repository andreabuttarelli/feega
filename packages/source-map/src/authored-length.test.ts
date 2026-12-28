import { describe, expect, it } from 'vitest';
import { collectAuthored } from './runtime.js';

const styleRule = (selectorText: string, width: string) => ({ selectorText, cssRules: [], style: { getPropertyValue: (name: string) => (name === 'width' ? width : '') } });

const element = { matches: (selector: string) => selector === '.box' || selector === ':is(.card) .box' || selector === ':is(.card).box',  ownerDocument: { defaultView: { matchMedia: () => ({ matches: true }) } } };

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

  it('finds a width in a rule nested under its parent', () => {
    const found = { width: false, height: false };
    const nested = { ...styleRule('.card', ''), cssRules: [styleRule('.box', '192px')] };
    collectAuthored(element, [nested], found);
    expect(found.width).toBe(true);
  });

  it('resolves & against the parent selector', () => {
    const found = { width: false, height: false };
    const nested = { ...styleRule('.card', ''), cssRules: [styleRule('&.box', '192px')] };
    collectAuthored(element, [nested], found);
    expect(found.width).toBe(true);
  });

  it('does not match a nested rule of another parent', () => {
    const found = { width: false, height: false };
    const nested = { ...styleRule('.other', ''), cssRules: [styleRule('.box', '192px')] };
    collectAuthored(element, [nested], found);
    expect(found.width).toBe(false);
  });
});
