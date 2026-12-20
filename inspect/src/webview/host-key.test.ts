import { describe, expect, it } from 'vitest';
import { HOST_KEY_PARAM, hostIdOf, hostKeyOf } from './host-key';

const KEY = 'a'.repeat(43);

const store = () => {
  const data = new Map<string, string>();

  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) };
};

describe('the host key a client is given when it attaches', () => {
  it('is read from the address fragment, which never reaches the relay, and kept for the tab', () => {
    const kept = store();

    expect(hostKeyOf(`#${HOST_KEY_PARAM}=${KEY}`, kept)).toBe(KEY);
    expect(hostKeyOf('', kept)).toBe(KEY);
  });

  it('is absent when none was given', () => {
    expect(hostKeyOf('#other=1', store())).toBeNull();
  });

  it('ignores a value that is not a key', () => {
    expect(hostKeyOf(`#${HOST_KEY_PARAM}=short`, store())).toBeNull();
  });

  it('names the host after the first label of the address', () => {
    expect(hostIdOf('abcdefghij.relay.example.com:8443')).toBe('abcdefghij');
  });
});
