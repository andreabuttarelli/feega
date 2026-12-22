import { describe, expect, it } from 'vitest';
import { MAX_WRONG_TOKENS, PAIRING_TTL_MS, Pairing } from './pairing';

const counter = () => {
  let n = 0;

  return () => `token-${++n}`;
};

const pairing = (clock: { at: number }) => new Pairing({ now: () => clock.at, random: counter() });

describe('Pairing', () => {
  it('is closed until the owner opens it', () => {
    const clock = { at: 0 };

    expect(pairing(clock).isOpen()).toBe(false);
    expect(pairing(clock).redeem('token-1')).toBe(false);
  });

  it('accepts a one-time token', () => {
    const clock = { at: 0 };
    const active = pairing(clock);

    expect(active.redeem(active.open())).toBe(true);
  });

  it('refuses the same token twice', () => {
    const clock = { at: 0 };
    const active = pairing(clock);
    const token = active.open();
    active.redeem(token);

    expect(active.redeem(token)).toBe(false);
  });

  it('refuses a token after 120 seconds', () => {
    const clock = { at: 0 };
    const active = pairing(clock);
    const token = active.open();
    clock.at = PAIRING_TTL_MS + 1;

    expect(active.redeem(token)).toBe(false);
    expect(active.isOpen()).toBe(false);
  });

  it('closes after too many wrong guesses, even for the right token', () => {
    const clock = { at: 0 };
    const active = pairing(clock);
    const token = active.open();
    for (let i = 0; i < MAX_WRONG_TOKENS; i++) {
      active.redeem('guess');
    }

    expect(active.isOpen()).toBe(false);
    expect(active.redeem(token)).toBe(false);
  });

  it('forgets the token when closed', () => {
    const clock = { at: 0 };
    const active = pairing(clock);
    const token = active.open();
    active.close();

    expect(active.redeem(token)).toBe(false);
  });
});
