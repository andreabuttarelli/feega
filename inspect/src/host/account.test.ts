import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { accountOfBody, accountToken, adoptLegacyAccount, fileAccountStore, liveAccount, memoryAccountStore, readAccountFile, renewing, writeAccountFile, type Account } from './account';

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

  it('notifies a change made right after subscribing', async () => {
    const attempts = 60;
    const missed: number[] = [];

    for (let attempt = 0; attempt < attempts; attempt++) {
      const store = fileAccountStore(file());
      const heard = vi.fn();
      const stop = store.subscribe!(heard);
      await store.write(account);
      await vi.waitFor(() => expect(heard).toHaveBeenCalled(), { timeout: 2000 }).catch(() => missed.push(attempt));
      stop();
    }

    expect(missed).toEqual([]);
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

describe('one session for every surface', () => {
  const account = accountOfBody(body)!;

  it('a sign-in on one surface is the session the other reads', async () => {
    const path = join(mkdtempSync(join(tmpdir(), 'feega-acc-')), 'cfg', 'session.json');
    const shell = fileAccountStore(path);
    const editor = fileAccountStore(path);
    const seen: Array<string | null> = [];
    const stop = shell.subscribe?.(() => {
      void shell.read().then((row) => seen.push(row?.user.email ?? null));
    });

    await editor.write(account);
    await vi.waitFor(() => expect(seen).toContain('a@b.co'));
    expect(await shell.read()).toEqual(account);

    await editor.clear();
    await vi.waitFor(() => expect(seen.at(-1)).toBeNull());
    expect(await shell.read()).toBeNull();
    stop?.();
  });

  it('refreshes once when two surfaces renew the same expired session', async () => {
    const path = join(mkdtempSync(join(tmpdir(), 'feega-acc-')), 'cfg', 'session.json');
    const expired: Account = { access_token: 'old', refresh_token: 'r1', expires_at: 1, user: { id: 'u1', email: 'a@b.co' } };
    const freshJwt = jwt({ sub: 'u1', email: 'a@b.co' });
    await fileAccountStore(path).write(expired);

    let current = 'r1';
    let calls = 0;
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      calls += 1;
      const sent = JSON.parse(String(init?.body)) as { refresh_token: string };
      await gate;
      if (sent.refresh_token !== current) {
        return new Response(JSON.stringify({ error: 'refused' }), { status: 401 });
      }
      current = 'r2';
      return Response.json({ access_token: freshJwt, refresh_token: 'r2', expires_at: Math.floor(Date.now() / 1000) + 3600 });
    });

    const shell = liveAccount({}, path);
    const editor = liveAccount({}, path);
    const pending = Promise.all([shell.read(), editor.read()]);
    try {
      await vi.waitFor(() => expect(calls).toBe(1));
      await new Promise((resolve) => setTimeout(resolve, 40));
      expect(calls).toBe(1);
      release();
      const [left, right] = await pending;

      expect(left?.refresh_token).toBe('r2');
      expect(right?.refresh_token).toBe('r2');
      expect(readAccountFile(path)).toMatchObject({ refresh_token: 'r2', user: { email: 'a@b.co' } });
    } finally {
      release();
      vi.unstubAllGlobals();
    }
  });

  it('refreshes when a dead process left the refresh lock behind', async () => {
    const path = join(mkdtempSync(join(tmpdir(), 'feega-acc-')), 'cfg', 'session.json');
    const expired: Account = { access_token: 'old', refresh_token: 'r1', expires_at: 1, user: { id: 'u1', email: 'a@b.co' } };
    const freshJwt = jwt({ sub: 'u1', email: 'a@b.co' });
    await fileAccountStore(path).write(expired);
    writeFileSync(`${path}.lock`, '0');
    vi.stubGlobal('fetch', async () => Response.json({ access_token: freshJwt, refresh_token: 'r2', expires_at: Math.floor(Date.now() / 1000) + 3600 }));

    try {
      expect((await liveAccount({}, path).read())?.refresh_token).toBe('r2');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('adoptLegacyAccount', () => {
  const account = accountOfBody(body)!;
  const sharedOf = () => join(mkdtempSync(join(tmpdir(), 'feega-acc-')), 'session.json');

  it('copies a desktop account into an empty shared session, then deletes the desktop file', () => {
    const shared = sharedOf();
    let removed = false;
    adoptLegacyAccount(account, shared, () => {
      removed = true;
    });

    expect(readAccountFile(shared)).toEqual(account);
    expect(removed).toBe(true);
  });

  it('keeps the shared session when both exist, and still deletes the desktop file', () => {
    const shared = sharedOf();
    const kept: Account = { ...account, refresh_token: 'shared' };
    writeAccountFile(shared, kept);
    let removed = false;
    adoptLegacyAccount({ ...account, refresh_token: 'desktop' }, shared, () => {
      removed = true;
    });

    expect(readAccountFile(shared)).toEqual(kept);
    expect(removed).toBe(true);
  });

  it('does nothing when there is no desktop account', () => {
    const shared = sharedOf();
    let removed = false;
    adoptLegacyAccount(null, shared, () => {
      removed = true;
    });

    expect(removed).toBe(false);
    expect(readAccountFile(shared)).toBeNull();
  });
});
