import { describe, expect, it } from 'vitest';
import { Gate, gateOf, loginRouteOf, probeGates } from './flow-gates';

describe('gateOf', () => {
  it('is protected when signed out lands on a login page', () => {
    expect(gateOf('/dashboard', '/login')).toBe(Gate.Protected);
    expect(gateOf('/account', '/auth/sign-in')).toBe(Gate.Protected);
  });

  it('is public when the page stays where it was asked', () => {
    expect(gateOf('/pricing', '/pricing')).toBe(Gate.Public);
  });

  it('is public when the page did not answer', () => {
    expect(gateOf('/pricing', null)).toBe(Gate.Public);
  });

  it('keeps the login page itself public', () => {
    expect(gateOf('/login', '/login')).toBe(Gate.Public);
  });
});

describe('loginRouteOf', () => {
  it('finds the login route of the project', () => {
    expect(loginRouteOf(['/', '/pricing', '/login', '/dashboard'])).toBe('/login');
  });

  it('is none when there is no login route', () => {
    expect(loginRouteOf(['/', '/pricing'])).toBeNull();
  });
});

describe('probeGates', () => {
  it('asks each page once, one after the other, and keeps the answers', async () => {
    const asked: string[] = [];
    const land = async (route: string) => (asked.push(route), route === '/dashboard' ? '/login' : route);

    const gates = await probeGates(['/', '/dashboard', '/login'], land);

    expect(asked).toEqual(['/', '/dashboard', '/login']);
    expect(gates).toEqual({ '/': Gate.Public, '/dashboard': Gate.Protected, '/login': Gate.Public });
  });

  it('reports each answer as it comes', async () => {
    const seen: string[] = [];

    await probeGates(['/a', '/b'], async (route) => route, (route) => seen.push(route));

    expect(seen).toEqual(['/a', '/b']);
  });
});
