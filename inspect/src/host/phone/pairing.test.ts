import { describe, expect, it } from 'vitest';
import { PAIRING_TTL_MS, Pairing } from './pairing';

const counter = () => {
  let n = 0;

  return () => `token-${++n}`;
};

const pairing = (clock: { at: number }) => new Pairing({ now: () => clock.at, random: counter() });

describe('Pairing', () => {
  it('is off until the owner allows a phone', () => {
    const clock = { at: 0 };

    expect(pairing(clock).redeem('token-1')).toBeNull();
  });

  it('turns a one-time token into a session', () => {
    const clock = { at: 0 };
    const active = pairing(clock);
    const token = active.enable();
    const session = active.redeem(token);

    expect(session).not.toBeNull();
    expect(active.admits(session!)).toBe(true);
  });

  it('refuses the same token twice', () => {
    const clock = { at: 0 };
    const active = pairing(clock);
    const token = active.enable();
    active.redeem(token);

    expect(active.redeem(token)).toBeNull();
  });

  it('refuses a token after it expired', () => {
    const clock = { at: 0 };
    const active = pairing(clock);
    const token = active.enable();
    clock.at = PAIRING_TTL_MS + 1;

    expect(active.redeem(token)).toBeNull();
  });

  it('refuses a token it never issued', () => {
    const clock = { at: 0 };
    const active = pairing(clock);
    active.enable();

    expect(active.redeem('guess')).toBeNull();
  });

  it('drops every session when the owner turns the phone off', () => {
    const clock = { at: 0 };
    const active = pairing(clock);
    const session = active.redeem(active.enable())!;
    active.disable();

    expect(active.admits(session)).toBe(false);
    expect(active.redeem(active.enable())).not.toBe(session);
  });

  it('does not admit an unknown session', () => {
    const clock = { at: 0 };
    const active = pairing(clock);
    active.enable();

    expect(active.admits('nope')).toBe(false);
  });
});
