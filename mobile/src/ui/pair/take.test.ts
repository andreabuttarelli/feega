import { describe, expect, it } from 'vitest';
import { keyPrintOf, phoneLinkOf, phonePageOf } from '../../../../packages/share-protocol/src/phone-link';
import { sealCrypto } from '../../seal/seal-crypto';
import { CodeSource, JoinEnd, TakeAction, joinEndOf, takeActionOf } from './take';

const WEB = 'https://oh.feega.app';
const PAGE = phonePageOf(WEB);
const CODE = phoneLinkOf(WEB, { hostId: 'abcdefghij', keyPrint: keyPrintOf('A'.repeat(43), sealCrypto.sha256), token: 'a1'.repeat(12) });

describe('taking a link or code', () => {
  it('joins the own computer for the bare page link when signed in', () => {
    expect(takeActionOf(PAGE, WEB, true, CodeSource.Scan)).toBe(TakeAction.Join);
    expect(takeActionOf(`${PAGE}/`, WEB, true, CodeSource.Scan)).toBe(TakeAction.Join);
  });

  it('asks to sign in for the bare page link when signed out', () => {
    expect(takeActionOf(PAGE, WEB, false, CodeSource.Scan)).toBe(TakeAction.SignIn);
  });

  it('attaches a pairing code and refuses nothing as a page link', () => {
    expect(takeActionOf(CODE, WEB, true, CodeSource.Scan)).toBe(TakeAction.Attach);
    expect(takeActionOf(CODE, WEB, false, CodeSource.Scan)).toBe(TakeAction.Attach);
  });

  it('attaches a page link on another site even when signed in', () => {
    expect(takeActionOf(phonePageOf('https://evil.example'), WEB, true, CodeSource.Scan)).toBe(TakeAction.Attach);
  });
});

describe('taking the code of a computer on this network', () => {
  const NEAR = 'feega://pair?host=192.168.1.2&port=5199&token=abc&hk=key&hid=abcdefghij';

  it.each([true, false])('pairs from a scan or a paste, signed in or not: %s', (signedIn) => {
    expect(takeActionOf(NEAR, WEB, signedIn, CodeSource.Scan)).toBe(TakeAction.Pair);
  });

  it('never pairs from a link that opened the app', () => {
    expect(takeActionOf(NEAR, WEB, false, CodeSource.Link)).toBe(TakeAction.Attach);
  });
});

describe('when joining ends', () => {
  it('goes home only when a computer is connected', () => {
    expect(joinEndOf(true)).toBe(JoinEnd.Home);
    expect(joinEndOf(false)).toBe(JoinEnd.Stay);
  });
});
