import { describe, expect, it } from 'vitest';
import { importUrlOf } from './import-url';

describe('importUrlOf', () => {
  it('keeps the origin of a full address and drops the path', () => {
    expect(importUrlOf('https://simon.figma.site/about?x=1')).toBe('https://simon.figma.site/');
  });

  it('adds https to a bare host', () => {
    expect(importUrlOf(' carlymoss.figma.site ')).toBe('https://carlymoss.figma.site/');
  });

  it('refuses text that is not an address', () => {
    expect(importUrlOf('')).toBeNull();
    expect(importUrlOf('localhost')).toBeNull();
    expect(importUrlOf('not a url')).toBeNull();
  });
});
