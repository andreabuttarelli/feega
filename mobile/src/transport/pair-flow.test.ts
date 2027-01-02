import { describe, expect, it, vi } from 'vitest';
import { keyPrintOf, phoneLinkOf, phonePageOf } from '../../../packages/share-protocol/src/phone-link';
import { sealCrypto } from '../seal/seal-crypto';
import { ConnectionKind } from './connect';
import { COMPUTER_OFF, NOT_A_CODE, OTHER_ACCOUNT, PairFailed, SIGN_IN_FIRST, WRONG_COMPUTER, pairFlow, sealedPrint, type PairPorts } from './pair-flow';
import { HostKind, type Host } from './relay';

const WEB = 'https://oh.feega.app';
const HOST_KEY = 'A'.repeat(43);
const CODE = { hostId: 'abcdefghij', keyPrint: keyPrintOf(HOST_KEY, sealCrypto.sha256), token: 'a1'.repeat(12) };
const LINK = phoneLinkOf(WEB, CODE);
const PAGE = phonePageOf(WEB);
const HOST: Host = { id: 'abcdefghij', name: 'Studio Mac', kind: HostKind.Own, online: true, projectId: null, lastSeenAt: null, platform: 'darwin' };

function ports(over: Partial<PairPorts> = {}) {
  const seen: unknown[] = [];
  const base: PairPorts = {
    web: WEB,
    signedIn: () => true,
    hosts: async () => [HOST],
    enroll: (code) => void seen.push(code),
    use: vi.fn(async () => undefined),
    ...over
  };

  return { base, seen };
}

describe('pairing by a scanned code', () => {
  it('enrolls with the code only while it connects, then forgets it', async () => {
    const { base, seen } = ports();

    await pairFlow(LINK, base);

    expect(seen).toEqual([{ hostId: CODE.hostId, keyPrint: CODE.keyPrint, token: CODE.token }, null]);
    expect(base.use).toHaveBeenCalledWith({ kind: ConnectionKind.Remote, hostId: CODE.hostId, name: 'Studio Mac' });
  });

  it('forgets the code when the connection fails', async () => {
    const { base, seen } = ports({ use: async () => Promise.reject(new Error('refused')) });

    await expect(pairFlow(LINK, base)).rejects.toThrow('refused');
    expect(seen.at(-1)).toBeNull();
  });

  it.each([
    ['something that is not a code', 'hello', NOT_A_CODE],
    ['the bare page link', PAGE, NOT_A_CODE],
    ['a code on another site', phoneLinkOf('https://evil.example', CODE), NOT_A_CODE]
  ])('refuses %s', async (_name, text, words) => {
    const { base } = ports();

    await expect(pairFlow(text, base)).rejects.toThrow(new PairFailed(words));
  });

  it('asks to sign in first', async () => {
    const { base } = ports({ signedIn: () => false });

    await expect(pairFlow(LINK, base)).rejects.toThrow(SIGN_IN_FIRST);
  });

  it('still refuses a page on another site', async () => {
    const { base } = ports();

    await expect(pairFlow(phonePageOf('https://evil.example'), base)).rejects.toThrow(NOT_A_CODE);
  });

  it('says it is another account when the computer is not in this account', async () => {
    const { base } = ports({ hosts: async () => [] });

    await expect(pairFlow(LINK, base)).rejects.toThrow(OTHER_ACCOUNT);
  });

  it('says the computer is off when it is offline', async () => {
    const { base } = ports({ hosts: async () => [{ ...HOST, online: false }] });

    await expect(pairFlow(LINK, base)).rejects.toThrow(COMPUTER_OFF);
  });
});

describe('the key print', () => {
  it('matches the print the computer put in the code', () => {
    expect(sealedPrint(HOST_KEY)).toBe(CODE.keyPrint);
  });

  it('names the wrong computer when the key differs', async () => {
    expect(WRONG_COMPUTER).toContain('Scan');
    expect(sealedPrint('B'.repeat(43))).not.toBe(CODE.keyPrint);
  });
});
