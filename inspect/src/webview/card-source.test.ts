import { describe, expect, it } from 'vitest';
import { cardContext, cardSrc, needsSignIn, type Facts } from './card-source';
import { Context } from './flow-context';
import { Gate } from './flow-gates';
import { NOT_FOUND_ROUTE } from './page-states';
import type { CardPlan } from './state-card';

const BASE = 'http://127.0.0.1:5000/';
const NONE: CardPlan = { steps: [], data: null, forced: null, visit: false, context: null, hold: false };

const facts = (over: Partial<Facts> = {}): Facts => ({ base: BASE, gates: {}, session: true, ...over });

const page = (route: string, target: string | null = route) => ({ route, target, variant: false });

describe('cardContext', () => {
  it('is open when the project has no login', () => {
    expect(cardContext('/pricing', null, facts())).toBe(Context.Open);
  });

  it('puts a public page signed out and a protected page signed in once the project has a login', () => {
    const gates = { '/pricing': Gate.Public, '/dashboard': Gate.Protected };

    expect(cardContext('/pricing', null, facts({ gates }))).toBe(Context.SignedOut);
    expect(cardContext('/dashboard', null, facts({ gates }))).toBe(Context.SignedIn);
  });

  it('lets a signed in or signed out state choose its own', () => {
    expect(cardContext('/pricing', { ...NONE, context: Context.SignedIn }, facts())).toBe(Context.SignedIn);
  });

  it('leaves a page of another app alone', () => {
    expect(cardContext('/@docs/intro', null, facts({ gates: { '/@docs/intro': Gate.Protected } }))).toBe(Context.Open);
  });
});

describe('cardSrc', () => {
  it('is the page on the address of its context', () => {
    const gates = { '/pricing': Gate.Public, '/dashboard': Gate.Protected };

    expect(cardSrc(page('/pricing'), null, facts({ gates }))).toBe('http://localhost:5000/pricing');
    expect(cardSrc(page('/dashboard'), null, facts({ gates }))).toBe('http://127.0.0.1:5000/dashboard');
  });

  it('is nothing for a dynamic page nobody gave a value', () => {
    expect(cardSrc(page('/blog/[slug]', null), null, facts())).toBeNull();
  });

  it('is nothing for a protected page while nobody is signed in', () => {
    expect(cardSrc(page('/dashboard'), null, facts({ gates: { '/dashboard': Gate.Protected }, session: false }))).toBeNull();
  });

  it('is nothing for a state card that has no plan', () => {
    expect(cardSrc({ ...page('/'), variant: true }, null, facts())).toBeNull();
  });

  it('is the not found page for the not found card', () => {
    expect(cardSrc({ ...page('/about'), variant: true }, { ...NONE, visit: true }, facts())).toBe(`http://127.0.0.1:5000${NOT_FOUND_ROUTE}`);
  });
});

describe('needsSignIn', () => {
  it('is true for a protected page with nobody signed in', () => {
    expect(needsSignIn('/dashboard', null, facts({ gates: { '/dashboard': Gate.Protected }, session: false }))).toBe(true);
  });

  it('is false once somebody is', () => {
    expect(needsSignIn('/dashboard', null, facts({ gates: { '/dashboard': Gate.Protected } }))).toBe(false);
  });

  it('is true for a signed in state with nobody signed in', () => {
    expect(needsSignIn('/', { ...NONE, context: Context.SignedIn }, facts({ session: false }))).toBe(true);
  });

  it('is false for a signed out card', () => {
    expect(needsSignIn('/pricing', null, facts({ gates: { '/dashboard': Gate.Protected }, session: false }))).toBe(false);
  });
});
