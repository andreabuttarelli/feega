import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { accountOfBody, accountToken, fileAccountStore, memoryAccountStore, renewing, type Account } from './account';

const jwt = (claims: object) => `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s`;
const body = { access_token: jwt({ sub: 'u1', email: 'a@b.co' }), refresh_token: 'r', expires_at: 99 };

describe('accountOfBody', () => {
  it('legge utente ed email dal token', () => {
    expect(accountOfBody(body)).toEqual({ access_token: body.access_token, refresh_token: 'r', expires_at: 99, user: { id: 'u1', email: 'a@b.co' } });
  });

  it('rifiuta un corpo senza token', () => {
    expect(accountOfBody({ refresh_token: 'r' })).toBeNull();
    expect(accountOfBody({ ...body, access_token: 'not-a-jwt' })).toBeNull();
  });
});

describe('fileAccountStore', () => {
  const file = () => join(mkdtempSync(join(tmpdir(), 'feega-acc-')), 'cfg', 'session.json');
  const account = accountOfBody(body)!;

  it('scrive il formato del CLI e lo rilegge', async () => {
    const path = file();
    const store = fileAccountStore(path);
    expect(await store.read()).toBeNull();
    await store.write(account);
    expect(JSON.parse(readFileSync(path, 'utf8'))).toEqual(account);
    expect(await store.read()).toEqual(account);
  });

  it('clear cancella la sessione', async () => {
    const store = fileAccountStore(file());
    await store.write(account);
    await store.clear();
    expect(await store.read()).toBeNull();
  });

  it('un file illeggibile vale come nessuna sessione', async () => {
    const path = file();
    const store = fileAccountStore(path);
    await store.write(account);
    writeFileSync(path, '{nope');
    expect(await store.read()).toBeNull();
  });
});

describe('memoryAccountStore', () => {
  it('conserva e cancella', async () => {
    const store = memoryAccountStore();
    await store.write(accountOfBody(body)!);
    expect((await store.read())?.user.email).toBe('a@b.co');
    await store.clear();
    expect(await store.read()).toBeNull();
  });
});

describe('accountToken', () => {
  const NOW_S = 1_000;
  const heldWith = async (expiresAt: number | null) => {
    const store = memoryAccountStore();
    if (expiresAt !== null) {
      await store.write({ access_token: 'jwt', refresh_token: 'r', expires_at: expiresAt, user: { id: 'u1', email: 'a@b.co' } } satisfies Account);
    }

    return store;
  };

  it('is the access token while it is valid', async () => {
    expect(await accountToken(await heldWith(NOW_S + 1), NOW_S)).toBe('jwt');
  });

  it('is null once the token expired', async () => {
    expect(await accountToken(await heldWith(NOW_S), NOW_S)).toBeNull();
  });

  it('is null when nobody is signed in', async () => {
    expect(await accountToken(await heldWith(null), NOW_S)).toBeNull();
  });
});

describe('renewing', () => {
  const NOW_S = 1_000;
  const now = () => NOW_S;
  const held = (expiresAt: number): Account => ({ access_token: 'old', refresh_token: 'r1', expires_at: expiresAt, user: { id: 'u1', email: 'a@b.co' } });
  const fresh: Account = { access_token: 'new', refresh_token: 'r2', expires_at: NOW_S + 3600, user: { id: 'u1', email: 'a@b.co' } };

  const storeWith = async (account: Account) => {
    const store = memoryAccountStore();
    await store.write(account);
    return store;
  };

  it('keeps a valid account without renewing it', async () => {
    const renewed: string[] = [];
    const store = renewing(await storeWith(held(NOW_S + 3600)), async (token) => (renewed.push(token), fresh), now);

    expect((await store.read())?.access_token).toBe('old');
    expect(renewed).toEqual([]);
  });

  it('renews an expired account with its refresh token and stores the new one', async () => {
    const inner = await storeWith(held(NOW_S - 1));
    const renewed: string[] = [];
    const store = renewing(inner, async (token) => (renewed.push(token), fresh), now);

    expect(await accountToken(store, NOW_S)).toBe('new');
    expect(renewed).toEqual(['r1']);
    expect(await inner.read()).toEqual(fresh);
  });

  it('renews shortly before expiry, not after a call already failed', async () => {
    const store = renewing(await storeWith(held(NOW_S + 10)), async () => fresh, now);

    expect((await store.read())?.access_token).toBe('new');
  });

  it('signs out when the refresh token is refused', async () => {
    const inner = await storeWith(held(NOW_S - 1));
    const store = renewing(inner, async () => null, now);

    expect(await store.read()).toBeNull();
    expect(await inner.read()).toBeNull();
  });

  it('keeps the session when the server cannot be reached', async () => {
    const inner = await storeWith(held(NOW_S - 1));
    const store = renewing(inner, async () => { throw new Error('offline'); }, now);

    expect(await accountToken(store, NOW_S)).toBeNull();
    expect((await inner.read())?.refresh_token).toBe('r1');
  });
});
