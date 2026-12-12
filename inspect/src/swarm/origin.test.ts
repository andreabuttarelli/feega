import { describe, expect, it } from 'vitest';
import { allowedOrigin } from './origin';

const HERE = 'http://localhost:4300/pricing';

describe('allowedOrigin', () => {
  it('allows a path of the project', () => {
    expect(allowedOrigin('/signup', HERE)).toBe(true);
    expect(allowedOrigin('http://localhost:4300/about', HERE)).toBe(true);
  });

  it('refuses another origin', () => {
    expect(allowedOrigin('https://evil.example/login', HERE)).toBe(false);
    expect(allowedOrigin('http://localhost:9999/', HERE)).toBe(false);
  });

  it('allows an origin registered as an external page', () => {
    expect(allowedOrigin('https://docs.example/start', HERE, () => ['https://docs.example'])).toBe(true);
  });

  it('refuses schemes that are not web pages', () => {
    expect(allowedOrigin('javascript:alert(1)', HERE)).toBe(false);
    expect(allowedOrigin('file:///etc/passwd', HERE)).toBe(false);
  });

  it('refuses what cannot be read as a url', () => {
    expect(allowedOrigin('http://', HERE)).toBe(false);
  });
});
