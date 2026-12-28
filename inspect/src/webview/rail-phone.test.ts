import { describe, expect, it } from 'vitest';
import { PhoneState } from '../host/phone-port';
import { RailCode, railCodeOf } from './rail-phone';

const LINK = 'https://oh.feega.app/pair#host.print.token';
const ADA = { id: 'p1', name: 'iPhone', lastUsedAt: null };

describe('the one code in the rail', () => {
  it('pairs when the computer offers a pairing link', () => {
    expect(railCodeOf({ state: PhoneState.Ready, link: LINK, phones: [] }, 0)).toBe(RailCode.Pair);
  });

  it('only gets the app when this computer cannot pair', () => {
    expect(railCodeOf(null, null)).toBe(RailCode.Install);
    expect(railCodeOf({ state: PhoneState.SignIn, phones: [] }, null)).toBe(RailCode.Install);
    expect(railCodeOf({ state: PhoneState.Unavailable, phones: [] }, null)).toBe(RailCode.Install);
  });

  it('waits for the code instead of showing another one', () => {
    expect(railCodeOf({ state: PhoneState.Closed, phones: [] }, null)).toBe(RailCode.Wait);
  });

  it('says connected once a new phone enrols', () => {
    expect(railCodeOf({ state: PhoneState.Ready, phones: [ADA] }, 0)).toBe(RailCode.Connected);
  });

  it('does not call an earlier phone a new one', () => {
    expect(railCodeOf({ state: PhoneState.Ready, link: LINK, phones: [ADA] }, 1)).toBe(RailCode.Pair);
  });
});
