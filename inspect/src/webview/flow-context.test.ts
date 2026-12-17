import { describe, expect, it } from 'vitest';
import { Context, urlIn } from './flow-context';

describe('urlIn', () => {
  it('leaves the open and signed in addresses alone', () => {
    expect(urlIn('http://127.0.0.1:5000/pricing', Context.Open)).toBe('http://127.0.0.1:5000/pricing');
    expect(urlIn('http://127.0.0.1:5000/pricing', Context.SignedIn)).toBe('http://127.0.0.1:5000/pricing');
  });

  it('puts signed out on the other loopback name, a separate storage partition', () => {
    expect(urlIn('http://127.0.0.1:5000/pricing?a=1', Context.SignedOut)).toBe('http://localhost:5000/pricing?a=1');
    expect(urlIn('http://localhost:5173/', Context.SignedOut)).toBe('http://127.0.0.1:5173/');
  });

  it('leaves an address outside the machine alone', () => {
    expect(urlIn('https://example.com/a', Context.SignedOut)).toBe('https://example.com/a');
  });
});
