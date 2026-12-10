import { describe, expect, it } from 'vitest';
import { memoryAccountStore } from '../../inspect/src/host/account';
import { callerTokenOf, relayUrlOf } from './cloud';

describe('relayUrlOf', () => {
  it('uses the public relay unless FEEGA_RELAY_URL says otherwise', () => {
    expect(relayUrlOf({})).toBe('wss://relay.feega.link/host');
    expect(relayUrlOf({ FEEGA_RELAY_URL: 'wss://relay.example.test/host' })).toBe('wss://relay.example.test/host');
  });
});

describe('callerTokenOf', () => {
  const HOST_ENV = { FEEGA_SHARE_HOST_TOKEN: 'host-token' };
  const FUTURE_S = Math.floor(Date.now() / 1000) + 3600;

  it('is the host token in a sandbox, where nobody is signed in', async () => {
    expect(await callerTokenOf(HOST_ENV, memoryAccountStore())).toBe('host-token');
  });

  it('is the account token when somebody is signed in', async () => {
    const store = memoryAccountStore();
    await store.write({ access_token: 'jwt', refresh_token: 'r', expires_at: FUTURE_S, user: { id: 'u1', email: 'a@b.co' } });

    expect(await callerTokenOf(HOST_ENV, store)).toBe('jwt');
  });

  it('is nothing on a machine with neither', async () => {
    expect(await callerTokenOf({}, memoryAccountStore())).toBeNull();
  });
});
