import { describe, expect, it } from 'vitest';
import type { OrgRole } from '$lib/org-roles';
import { LimitReset, type Entitlement } from './ports';
import { KeyRefusal, orgAiKey, type OrgAiKeyDeps } from './org-ai-key';
import { fakeKeys, fakeStore } from './testing/fake-keys';

const ORG = 'org-1';
const USER = 'user-1';

type Setup = { role?: OrgRole | null; entitlement?: Entitlement | null };

function setup({ role = 'owner', entitlement = { seats: 1 } }: Setup = {}) {
  const keys = fakeKeys();
  const store = fakeStore();
  const deps: OrgAiKeyDeps = {
    roles: { roleOf: async () => role },
    entitlement: { of: async () => entitlement },
    store,
    keys
  };

  return { deps, keys, store };
}

describe('orgAiKey refuses without creating anything', () => {
  it.each([
    ['a free or lapsed org', { entitlement: null }, KeyRefusal.NotEntitled],
    ['a non member', { role: null }, KeyRefusal.NotMember],
    ['a viewer seat', { role: 'viewer' as const }, KeyRefusal.NotEditor],
    ['a content editor seat', { role: 'content_editor' as const }, KeyRefusal.NotEditor]
  ])('for %s', async (_name, input, refusal) => {
    const { deps, keys, store } = setup(input);

    expect(await orgAiKey(deps, ORG, USER)).toEqual({ ok: false, refusal });
    expect(keys.created).toHaveLength(0);
    expect(store.rows.size).toBe(0);
  });

  it('checks membership before entitlement so a stranger learns nothing about the plan', async () => {
    const { deps } = setup({ role: null, entitlement: null });

    expect(await orgAiKey(deps, ORG, USER)).toEqual({ ok: false, refusal: KeyRefusal.NotMember });
  });
});

describe('orgAiKey for an entitled editor', () => {
  it('creates a monthly limited key and stores it', async () => {
    const { deps, keys, store } = setup();

    const result = await orgAiKey(deps, ORG, USER);

    expect(keys.created).toEqual([{ name: `feega-org-${ORG}`, limit: 3, limitReset: LimitReset.Monthly }]);
    expect(result).toMatchObject({ ok: true, key: 'sk-or-fake-1', hash: 'hash-1', limit: 3, remaining: 3, usage: 0 });
    expect(store.rows.get(ORG)).toEqual({ hash: 'hash-1', key: 'sk-or-fake-1' });
  });

  it('sizes a team limit per editor seat', async () => {
    const { deps, keys } = setup({ entitlement: { seats: 4 } });

    await orgAiKey(deps, ORG, USER);

    expect(keys.created[0].limit).toBe(20);
  });

  it('reuses the stored key and reads the live balance', async () => {
    const { deps, keys } = setup();
    await orgAiKey(deps, ORG, USER);
    keys.spend('hash-1', 1.25);

    const second = await orgAiKey(deps, ORG, USER);

    expect(keys.created).toHaveLength(1);
    expect(second).toMatchObject({ ok: true, key: 'sk-or-fake-1', remaining: 1.75, usage: 1.25 });
  });

  it('turns a key back on when the plan is entitled again', async () => {
    const { deps, keys } = setup();
    await orgAiKey(deps, ORG, USER);
    await keys.update('hash-1', { disabled: true });

    await orgAiKey(deps, ORG, USER);

    expect(keys.held.get('hash-1')!.disabled).toBe(false);
  });

  it('stores nothing when OpenRouter fails to create the key', async () => {
    const { deps, keys, store } = setup();
    keys.create = async () => {
      throw new Error('provider down');
    };

    await expect(orgAiKey(deps, ORG, USER)).rejects.toThrow('provider down');
    expect(store.rows.size).toBe(0);
  });
});
