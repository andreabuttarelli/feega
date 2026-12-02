import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { HANDOFF_TTL_SECONDS, HandoffCheck, challengeOfState, openHandoff, sealHandoff } from './cli-handoff';

const SECRET = 'relay-secret';
const NOW = 1_000_000;
const VERIFIER = 'verifier-of-the-cli';
const CHALLENGE = createHash('sha256').update(VERIFIER).digest('base64url');
const STATE = `app.s1.${CHALLENGE}`;
const SESSION = { access_token: 'a', refresh_token: 'r', expires_at: 99 };

describe('challengeOfState', () => {
  it('reads the challenge the CLI put at the end of its state', () => {
    expect(challengeOfState(STATE)).toBe(CHALLENGE);
  });

  it('answers null for a state without one', () => {
    expect(challengeOfState('app.s1')).toBeNull();
    expect(challengeOfState('')).toBeNull();
  });
});

describe('handoff code', () => {
  it('opens with the verifier of the CLI that asked for it', async () => {
    const code = await sealHandoff({ session: SESSION, state: STATE, secret: SECRET, now: NOW });

    expect(await openHandoff({ code, verifier: VERIFIER, secret: SECRET, now: NOW + 1 })).toEqual({ check: HandoffCheck.Valid, session: SESSION, state: STATE });
  });

  it('keeps the tokens out of the code', async () => {
    const code = await sealHandoff({ session: { ...SESSION, access_token: 'visible-token' }, state: STATE, secret: SECRET, now: NOW });

    expect(Buffer.from(code, 'base64url').toString('latin1')).not.toContain('visible-token');
  });

  it('refuses another verifier', async () => {
    const code = await sealHandoff({ session: SESSION, state: STATE, secret: SECRET, now: NOW });

    expect((await openHandoff({ code, verifier: 'stolen-guess', secret: SECRET, now: NOW })).check).toBe(HandoffCheck.WrongVerifier);
  });

  it('expires', async () => {
    const code = await sealHandoff({ session: SESSION, state: STATE, secret: SECRET, now: NOW });

    expect((await openHandoff({ code, verifier: VERIFIER, secret: SECRET, now: NOW + HANDOFF_TTL_SECONDS + 1 })).check).toBe(HandoffCheck.Expired);
  });

  it('refuses a code sealed with another secret, tampered with, or not a code', async () => {
    const code = await sealHandoff({ session: SESSION, state: STATE, secret: SECRET, now: NOW });
    const tampered = `${code.slice(0, -2)}${code.endsWith('AA') ? 'BB' : 'AA'}`;

    expect((await openHandoff({ code, verifier: VERIFIER, secret: 'other', now: NOW })).check).toBe(HandoffCheck.Malformed);
    expect((await openHandoff({ code: tampered, verifier: VERIFIER, secret: SECRET, now: NOW })).check).toBe(HandoffCheck.Malformed);
    expect((await openHandoff({ code: 'nonsense', verifier: VERIFIER, secret: SECRET, now: NOW })).check).toBe(HandoffCheck.Malformed);
  });

  it('does not seal a state without a challenge', async () => {
    await expect(sealHandoff({ session: SESSION, state: 'app.s1', secret: SECRET, now: NOW })).rejects.toThrow();
  });
});
