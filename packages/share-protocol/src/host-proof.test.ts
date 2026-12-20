import { describe, expect, it } from 'vitest';
import { HostAction, hostKeyPair, isHostPublicKey, proofHeader, verifyProof } from './host-proof';

const NOW_MS = Date.UTC(2026, 11, 20, 12);
const HOST = 'abcdefghij';

describe('host proof', () => {
  it('accepts a request signed by the host key', async () => {
    const keys = await hostKeyPair();
    const header = await proofHeader(keys.privateKey, HOST, HostAction.Token, NOW_MS);

    expect(await verifyProof(keys.publicKey, header, HOST, HostAction.Token, NOW_MS)).toBe(true);
  });

  it('refuses another key, another host, another action and a stale clock', async () => {
    const keys = await hostKeyPair();
    const other = await hostKeyPair();
    const header = await proofHeader(keys.privateKey, HOST, HostAction.Token, NOW_MS);

    expect(await verifyProof(other.publicKey, header, HOST, HostAction.Token, NOW_MS)).toBe(false);
    expect(await verifyProof(keys.publicKey, header, 'bcdefghijk', HostAction.Token, NOW_MS)).toBe(false);
    expect(await verifyProof(keys.publicKey, header, HOST, HostAction.Revoke, NOW_MS)).toBe(false);
    expect(await verifyProof(keys.publicKey, header, HOST, HostAction.Token, NOW_MS + 5 * 60_000)).toBe(false);
  });

  it('refuses a malformed header or key', async () => {
    const keys = await hostKeyPair();

    expect(await verifyProof(keys.publicKey, 'nonsense', HOST, HostAction.Token, NOW_MS)).toBe(false);
    expect(await verifyProof('short', '1.2', HOST, HostAction.Token, NOW_MS)).toBe(false);
    expect(isHostPublicKey(keys.publicKey)).toBe(true);
    expect(isHostPublicKey('short')).toBe(false);
  });
});
