import { describe, expect, it } from 'vitest';
import { openGrant, sealGrant, type Grant, type HeldGrant } from '$lib/server/cloud-vm/grant-cookie';
import { connectAccount, disconnectAccount, heldGrantOf, keepRenewed, type Vault } from './account';

const SECRET = 'secret';
const USER = 'user-1';
const GRANT: Grant = { token: 'ghu_1', expiresAt: 5000, refreshToken: 'ghr_1', refreshExpiresAt: 9000 };
const held = (userId = USER, token = 'ghu_1'): HeldGrant => ({ userId, grant: { ...GRANT, token }, user: { login: 'ada', avatar: '' } });

function memoryVault(initial: string | null = null) {
  const state = { sealed: initial, saved: null as unknown, removed: 0, renewed: [] as string[] };
  const vault: Vault = {
    sealedGrantOf: async () => state.sealed,
    save: async (_user, connection, sealed) => {
      state.saved = connection;
      state.sealed = sealed;
    },
    renew: async (_user, sealed) => void state.renewed.push(sealed),
    remove: async () => void (state.removed += 1, (state.sealed = null))
  };

  return { vault, state };
}

describe('heldGrantOf', () => {
  it('prefers the account grant over the browser cookie', async () => {
    const { vault } = memoryVault(sealGrant(held(USER, 'ghu_account'), SECRET));
    const found = await heldGrantOf({ cookie: sealGrant(held(USER, 'ghu_cookie'), SECRET), secret: SECRET, userId: USER, vault });

    expect(found?.grant.token).toBe('ghu_account');
  });

  it('falls back to the cookie when the account never connected', async () => {
    const { vault } = memoryVault();
    const found = await heldGrantOf({ cookie: sealGrant(held(USER, 'ghu_cookie'), SECRET), secret: SECRET, userId: USER, vault });

    expect(found?.grant.token).toBe('ghu_cookie');
  });

  it('is null with neither, and never hands another user a grant', async () => {
    const { vault } = memoryVault(sealGrant(held('someone-else'), SECRET));

    expect(await heldGrantOf({ cookie: undefined, secret: SECRET, userId: USER, vault })).toBeNull();
  });
});

describe('connectAccount', () => {
  const hubOf = (installationIds: number[]) => ({ account: async () => ({ githubUserId: 42, login: 'ada', avatar: 'a', installationIds }) });

  it('stores who the user is on GitHub and the grant sealed, readable on every surface', async () => {
    const { vault, state } = memoryVault();
    await connectAccount({ userId: USER, grant: () => GRANT, secret: SECRET, hub: hubOf([7]), vault });

    expect(state.saved).toEqual({ githubUserId: 42, login: 'ada', avatar: 'a', installationIds: [7] });
    expect(openGrant(state.sealed ?? '', SECRET, USER)?.grant.token).toBe('ghu_1');
  });
});

describe('keepRenewed', () => {
  it('writes the rotated grant to the account so no other surface keeps a dead refresh token', async () => {
    const { vault, state } = memoryVault(sealGrant(held(), SECRET));
    await keepRenewed({ vault, secret: SECRET, held: held(), grant: { ...GRANT, token: 'ghu_2' } });

    expect(openGrant(state.renewed[0], SECRET, USER)?.grant.token).toBe('ghu_2');
  });
});

describe('disconnectAccount', () => {
  it('forgets the grant', async () => {
    const { vault, state } = memoryVault(sealGrant(held(), SECRET));
    await disconnectAccount(USER, vault);

    expect(state.removed).toBe(1);
  });
});
