import { describe, expect, it } from 'vitest';
import { fontFamilyOf, idOf, numberOf, urlOf } from './known-values';

describe('writing only known values', () => {
  it('keeps numbers and turns everything else into zero', () => {
    expect(numberOf(1.5)).toBe(1.5);
    expect(numberOf('12')).toBe(12);
    expect(numberOf('"/><script>')).toBe(0);
    expect(numberOf(Infinity)).toBe(0);
    expect(numberOf(undefined)).toBe(0);
  });

  it('keeps a font family to letters, digits, space, dot, dash and underscore', () => {
    expect(fontFamilyOf('Inter Tight')).toBe('Inter Tight');
    expect(fontFamilyOf('Roboto Mono-2.0_x')).toBe('Roboto Mono-2.0_x');
    expect(fontFamilyOf('x"; } </style><script>alert(1)</script> {a}`$')).toBe('x stylescriptalert1script a');
    expect(fontFamilyOf(42)).toBe('');
  });

  it('keeps an id to letters and digits', () => {
    expect(idOf(123)).toBe('123');
    expect(idOf('*/</style><script>')).toBe('stylescript');
    expect(idOf(undefined)).toBe('');
  });

  it.each(['/img/a.png', './a.png', '../a.png', 'a/b.png', 'https://x.test/a.png?v=1&w=2', 'http://x.test/a.png'])('lets %s through', (url) => {
    expect(urlOf(url)).toBe(url);
  });

  it.each(['javascript:alert(1)', ' JavaScript:alert(1)', 'data:text/html,<script>', 'vbscript:x', 'a.png" onerror="x', '/a.png"><script>', "a'b", 'a b', 'a`b', 'a{b}'])('refuses %s', (url) => {
    expect(urlOf(url)).toBe('');
  });
});
