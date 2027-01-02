import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { hostKeyPair } from './host-proof';
import { keyPrintOf, parsePhoneLink, phoneLinkOf, phonePageOf, phoneQrOn } from './phone-link';

const WEB = 'https://oh.feega.app';
const TOKEN = 'a1'.repeat(12);
const sha256 = (data: Uint8Array) => new Uint8Array(createHash('sha256').update(data).digest());

async function link() {
  const { publicKey } = await hostKeyPair();

  return { hostId: 'abcdefghij', keyPrint: keyPrintOf(publicKey, sha256), token: TOKEN };
}

describe('the phone link', () => {
  it('keeps every secret in the fragment, which no server receives', async () => {
    const made = phoneLinkOf(WEB, await link());
    const url = new URL(made);

    expect(url.origin).toBe(WEB);
    expect(url.pathname).toBe('/pair');
    expect(url.search).toBe('');
    expect(url.hash).toContain(TOKEN);
    expect(made.split('#')[0]).not.toContain(TOKEN);
  });

  it('is short enough for a QR code with large squares', async () => {
    expect(phoneLinkOf(WEB, await link()).length).toBeLessThanOrEqual(90);
  });

  it('names the page with no code on it', () => {
    expect(phonePageOf(WEB)).toBe('https://oh.feega.app/pair');
    expect(phonePageOf(`${WEB}/`)).toBe('https://oh.feega.app/pair');
    expect(parsePhoneLink(phonePageOf(WEB))).toBeNull();
  });

  it('reads back what it made', async () => {
    const made = await link();

    expect(parsePhoneLink(phoneLinkOf(WEB, made))).toEqual({ ...made, origin: WEB });
  });

  it('names the key by a print that another key does not share', async () => {
    const one = await hostKeyPair();
    const other = await hostKeyPair();

    expect(keyPrintOf(one.publicKey, sha256)).toBe(keyPrintOf(one.publicKey, sha256));
    expect(keyPrintOf(one.publicKey, sha256)).not.toBe(keyPrintOf(other.publicKey, sha256));
  });

  it('refuses a link without a secret, or with a secret in the query', async () => {
    const made = await link();
    const fragment = phoneLinkOf(WEB, made).split('#')[1];

    expect(parsePhoneLink(`${WEB}/pair`)).toBeNull();
    expect(parsePhoneLink(`${WEB}/pair?${fragment}`)).toBeNull();
    expect(parsePhoneLink(`${WEB}/other#${fragment}`)).toBeNull();
  });

  it('refuses a plain http link that is not this computer', async () => {
    const made = await link();

    expect(parsePhoneLink(phoneLinkOf('http://oh.feega.app', made))).toBeNull();
    expect(parsePhoneLink(phoneLinkOf('http://127.0.0.1:5173', made))).not.toBeNull();
  });

  it('refuses a short token, a bad host id and a bad print', async () => {
    const made = await link();

    expect(parsePhoneLink(phoneLinkOf(WEB, { ...made, token: 'short' }))).toBeNull();
    expect(parsePhoneLink(phoneLinkOf(WEB, { ...made, hostId: 'NOT-A-SID' }))).toBeNull();
    expect(parsePhoneLink(phoneLinkOf(WEB, { ...made, keyPrint: 'AAAA' }))).toBeNull();
  });

  it('is on unless the switch is exactly 0', () => {
    expect(phoneQrOn(undefined)).toBe(true);
    expect(phoneQrOn('0')).toBe(false);
    expect(phoneQrOn('1')).toBe(true);
  });
});
