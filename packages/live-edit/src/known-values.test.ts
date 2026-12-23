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

  it.each(['Inter Tight', 'Roboto Mono-2.0_x', 'Söhne', '游ゴシック', 'Noto Sans JP', 'Font+Plus', 'D-DIN (OTF)'])('keeps the honest family %s', (family) => {
    expect(fontFamilyOf(family)).toBe(family);
  });

  it('drops what could close a string, a block or open an expression', () => {
    expect(fontFamilyOf('x"; } </style><script>alert(1)</script> {a}`$')).toBe('x stylescriptalert(1)script a');
    expect(fontFamilyOf(42)).toBe('');
  });

  it('keeps an id to letters and digits', () => {
    expect(idOf(123)).toBe('123');
    expect(idOf('*/</style><script>')).toBe('stylescript');
    expect(idOf(undefined)).toBe('');
  });

  it.each(['/img/a.png', './a.png', '../a.png', 'a/b.png', 'https://x.test/a.png?v=1&w=2', 'http://x.test/a.png', 'data:image/png;base64,iVBORw0KGgo=', 'data:image/svg+xml;base64,PHN2Zz4=', 'img/a%20b.png'])('lets %s through', (url) => {
    expect(urlOf(url)).toBe(url);
  });

  it('percent-encodes what does not belong in a file name instead of dropping the picture', () => {
    expect(urlOf('img/my photo (1).png')).toBe('img/my%20photo%20%281%29.png');
    expect(urlOf('img/café.png')).toBe('img/caf%C3%A9.png');
    expect(urlOf('a.png" onerror="x')).toBe('a.png%22%20onerror=%22x');
    expect(urlOf('data:image/svg+xml,<svg onload="x">')).toBe('data:image/svg+xml,%3Csvg%20onload=%22x%22%3E');
  });

  it.each(['javascript:alert(1)', 'JavaScript:alert(1)', ' javascript:alert(1)', 'data:text/html,<script>', 'data:image/html;base64,AAAA', 'vbscript:x', 'file:///etc/passwd'])('refuses %s', (url) => {
    expect(urlOf(url)).toBe('');
  });
});
