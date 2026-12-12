import { describe, expect, it } from 'vitest';
import { originCookies } from './origin-cookies';

const URL_OF = new URL('https://app.example/account/home');

describe('originCookies', () => {
  it('sends back what the origin set', () => {
    const jar = originCookies();
    jar.store(['sid=abc; Path=/; HttpOnly; Secure', 'theme=dark'], URL_OF);

    expect(jar.header(URL_OF)).toBe('sid=abc; theme=dark');
  });

  it('keeps one jar per instance', () => {
    const one = originCookies();
    const other = originCookies();
    one.store(['sid=abc'], URL_OF);

    expect(other.header(URL_OF)).toBe('');
  });

  it('drops a cookie the origin expires', () => {
    const jar = originCookies();
    jar.store(['sid=abc; Path=/'], URL_OF);
    jar.store(['sid=; Path=/; Max-Age=0'], URL_OF);

    expect(jar.header(URL_OF)).toBe('');
  });

  it('forgets a cookie past its lifetime', () => {
    let now = 1000;
    const jar = originCookies(() => now);
    jar.store(['sid=abc; Max-Age=10'], URL_OF);
    now += 11_000;

    expect(jar.header(URL_OF)).toBe('');
  });

  it('sends a path cookie only under its path', () => {
    const jar = originCookies();
    jar.store(['admin=1; Path=/admin'], URL_OF);

    expect(jar.header(new URL('https://app.example/'))).toBe('');
    expect(jar.header(new URL('https://app.example/admin/x'))).toBe('admin=1');
  });
});
