import { describe, expect, it } from 'vitest';
import { jwtVerify } from 'jose';
import { roomTokenMinter } from './room-token';

const SECRET = 'a-long-enough-jwt-secret-for-tests-only';

describe('roomTokenMinter', () => {
  it('signs an authenticated Realtime token for the seat that expires with it', async () => {
    const until = Date.now() + 60_000;
    const token = await roomTokenMinter(SECRET)!('seat-1', until);
    const { payload } = await jwtVerify(token, new TextEncoder().encode(SECRET));

    expect(payload).toMatchObject({ sub: 'seat-1', role: 'authenticated', aud: 'authenticated', exp: Math.floor(until / 1000) });
  });

  it('mints nothing without a secret', () => {
    expect(roomTokenMinter(undefined)).toBeNull();
  });
});
