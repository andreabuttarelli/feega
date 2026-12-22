import { ed25519 } from '@noble/curves/ed25519.js';
import { describe, expect, it } from 'vitest';
import { b64url } from '../../../../packages/share-protocol/src/host-proof';
import { CHALLENGE_TTL_MS, Challenges, proofText, proofValid } from './proof';

const phoneKey = () => {
  const { secretKey, publicKey } = ed25519.keygen();

  return { publicKey: b64url(publicKey), sign: (text: string) => b64url(ed25519.sign(new TextEncoder().encode(text), secretKey)) };
};

const clock = { at: 0 };
let n = 0;
const challenges = () => new Challenges({ now: () => clock.at, random: () => `c${++n}` });

describe('a phone proving its key', () => {
  it('accepts a fresh challenge signed by the paired key', async () => {
    const key = phoneKey();
    const pending = challenges();
    const challenge = pending.issue('dev');
    const signature = key.sign(proofText('host', 'dev', challenge));

    expect(pending.consume('dev', challenge)).toBe(true);
    expect(await proofValid(key.publicKey, signature, proofText('host', 'dev', challenge))).toBe(true);
  });

  it('refuses a signature from another key', async () => {
    const challenge = 'c';

    expect(await proofValid(phoneKey().publicKey, phoneKey().sign(proofText('host', 'dev', challenge)), proofText('host', 'dev', challenge))).toBe(false);
  });

  it('refuses an answer meant for another computer or device', async () => {
    const key = phoneKey();
    const signature = key.sign(proofText('other-host', 'dev', 'c'));

    expect(await proofValid(key.publicKey, signature, proofText('host', 'dev', 'c'))).toBe(false);
    expect(await proofValid(key.publicKey, key.sign(proofText('host', 'dev', 'c')), proofText('host', 'dev2', 'c'))).toBe(false);
  });

  it('refuses garbage instead of throwing', async () => {
    expect(await proofValid(phoneKey().publicKey, '!!', 'text')).toBe(false);
    expect(await proofValid('not a key', 'AAAA', 'text')).toBe(false);
  });
});

describe('challenges', () => {
  it('works once: a replayed answer is refused', () => {
    const pending = challenges();
    const challenge = pending.issue('dev');

    expect(pending.consume('dev', challenge)).toBe(true);
    expect(pending.consume('dev', challenge)).toBe(false);
  });

  it('refuses an old challenge', () => {
    clock.at = 0;
    const pending = challenges();
    const challenge = pending.issue('dev');
    clock.at = CHALLENGE_TTL_MS + 1;

    expect(pending.consume('dev', challenge)).toBe(false);
  });

  it('refuses a challenge the host never issued, or issued to another device', () => {
    clock.at = 0;
    const pending = challenges();
    const challenge = pending.issue('dev');

    expect(pending.consume('dev', 'made-up')).toBe(false);
    expect(pending.consume('other', challenge)).toBe(false);
  });
});
