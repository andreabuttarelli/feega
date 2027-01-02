import { describe, expect, it } from 'vitest';
import { sessionAfter, storedSession } from './opening';

const session = { access_token: 'a', refresh_token: 'r', user: { id: 'ada' } };
const storage = (value: string | null) => ({ getItem: async () => value });

describe('the session the app opens with', () => {
  it('is the saved one, without waiting for the network', async () => {
    expect(await storedSession(storage(JSON.stringify(session)), 'key')).toEqual(session);
  });

  it('is none when nothing usable is saved', async () => {
    expect(await storedSession(storage(null), 'key')).toBeNull();
    expect(await storedSession(storage('{'), 'key')).toBeNull();
    expect(await storedSession(storage('{"user":{}}'), 'key')).toBeNull();
  });

  it('survives an offline start and ends with a sign out', () => {
    expect(sessionAfter('INITIAL_SESSION', null, session)).toBe(session);
    expect(sessionAfter('SIGNED_OUT', null, session)).toBeNull();
    expect(sessionAfter('TOKEN_REFRESHED', { ...session, access_token: 'b' }, session)).toMatchObject({ access_token: 'b' });
  });
});
