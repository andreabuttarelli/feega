import { describe, expect, it } from 'vitest';
import { installRandom } from './install-random';

const fill = <T extends ArrayBufferView>(array: T): T => array;

describe('installRandom', () => {
  it('leaves the engine source alone when it has one', () => {
    const target: { crypto?: { getRandomValues?: typeof fill } } = { crypto: { getRandomValues: fill } };

    installRandom(target, undefined);

    expect(target.crypto?.getRandomValues).toBe(fill);
  });

  it('falls back to the native source when the engine has none', () => {
    const target: { crypto?: { getRandomValues?: typeof fill } } = {};

    installRandom(target, fill);

    expect(target.crypto?.getRandomValues).toBe(fill);
  });

  it('fails loudly when there is no random source at all, so no key is made without one', () => {
    expect(() => installRandom({}, undefined)).toThrow(/random/i);
  });
});
