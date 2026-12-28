import { describe, expect, it } from 'vitest';
import { IPHONE_APP_LINK } from '../../../packages/share-protocol/src/phone-link';
import { PhoneState } from '../host/phone-port';
import { railConnected, railLinkOf } from './rail-phone';

const LINK = 'https://oh.feega.app/pair#host.print.token';
const ADA = { id: 'p1', name: 'iPhone', lastUsedAt: null };

describe('the iOS code in the rail', () => {
  it('carries the pairing link when the computer offers one', () => {
    expect(railLinkOf({ state: PhoneState.Ready, link: LINK, phones: [] })).toBe(LINK);
  });

  it('gets the app otherwise', () => {
    expect(railLinkOf(null)).toBe(IPHONE_APP_LINK);
    expect(railLinkOf({ state: PhoneState.Closed, phones: [] })).toBe(IPHONE_APP_LINK);
    expect(railLinkOf({ state: PhoneState.SignIn, phones: [] })).toBe(IPHONE_APP_LINK);
  });

  it('says connected only for a phone enrolled since the code was shown', () => {
    const pairing = { state: PhoneState.Ready, phones: [ADA] };

    expect(railConnected(pairing, 0)).toBe(true);
    expect(railConnected(pairing, 1)).toBe(false);
    expect(railConnected(pairing, null)).toBe(false);
  });
});
