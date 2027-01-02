import { describe, expect, it } from 'vitest';
import { PhoneState } from '../host/phone-port';
import { railConnected, railLinkOf } from './rail-phone';

const LINK = 'https://oh.feega.app/pair#host.print.token';
const PAGE = 'https://oh.feega.app/pair';
const ADA = { id: 'p1', name: 'iPhone', lastUsedAt: null };

describe('the iOS code in the rail', () => {
  it('falls back to the page with no pairing', () => {
    expect(railLinkOf(null)).toBe(PAGE);
  });

  it('falls back to the page when signed out', () => {
    expect(railLinkOf({ state: PhoneState.SignIn, phones: [] })).toBe(PAGE);
  });

  it('falls back to the page when phone access is off', () => {
    expect(railLinkOf({ state: PhoneState.Off, phones: [] })).toBe(PAGE);
    expect(railLinkOf({ state: PhoneState.Unavailable, phones: [] })).toBe(PAGE);
  });

  it('falls back to the page while waiting for a code', () => {
    expect(railLinkOf({ state: PhoneState.Closed, phones: [] })).toBe(PAGE);
    expect(railLinkOf({ state: PhoneState.Ready, phones: [] })).toBe(PAGE);
  });

  it('carries the pairing link when ready', () => {
    expect(railLinkOf({ state: PhoneState.Ready, link: LINK, phones: [] })).toBe(LINK);
  });

  it('builds the page on another web address', () => {
    expect(railLinkOf(null, 'https://feega.test')).toBe('https://feega.test/pair');
  });

  it('says connected only for a phone enrolled since the code was shown', () => {
    const pairing = { state: PhoneState.Ready, phones: [ADA] };

    expect(railConnected(pairing, 0)).toBe(true);
    expect(railConnected(pairing, 1)).toBe(false);
    expect(railConnected(pairing, null)).toBe(false);
  });
});
