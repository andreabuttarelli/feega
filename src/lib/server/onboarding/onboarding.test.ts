import { describe, expect, it, vi } from 'vitest';
import type { User } from '@supabase/supabase-js';
import { OrgRoleName } from '$lib/org-roles';
import { onboardingPathFor, readOnboarding, type OnboardingDeps } from './onboarding';

const user = { id: 'u1', email: 'ada@acme.dev', app_metadata: {}, user_metadata: { full_name: 'Ada Lovelace' } } as unknown as User;

type Reads = { started: string[]; release: () => void };

function fakeDb(rows: { name: string | null; onboarding_profile_at: string | null }): { db: never; reads: Reads } {
  const started: string[] = [];
  let release: () => void = () => {};
  const gate = new Promise<void>((open) => (release = open));
  const db = {
    from: () => ({
      select: (columns: string) => ({
        eq: () => ({
          maybeSingle: async () => {
            started.push(columns);
            await gate;
            return { data: rows };
          }
        })
      })
    })
  };

  return { db: db as never, reads: { started, release } };
}

function fakeDeps(role: OrgRoleName, orgName: string): OnboardingDeps {
  return {
    enterApp: vi.fn(async () => ({ orgId: 'org-1' })),
    listMemberships: vi.fn(async () => [{ org: { id: 'org-1', name: orgName, slug: 'acme' }, role }]),
    saveName: vi.fn(),
    renameOrg: vi.fn()
  };
}

describe('reading the onboarding state', () => {
  it('reads the name and the profile step together, not one after the other', async () => {
    const { db, reads } = fakeDb({ name: 'Ada Lovelace', onboarding_profile_at: '2026-12-01T00:00:00Z' });
    const pending = onboardingPathFor(db, user, null, '/app', fakeDeps(OrgRoleName.Owner, 'Acme'));

    await vi.waitFor(() => expect(reads.started).toEqual(['name', 'onboarding_profile_at']));
    reads.release();

    await expect(pending).resolves.toBeNull();
  });

  it('asks for the profile step when it is still pending', async () => {
    const { db, reads } = fakeDb({ name: 'Ada Lovelace', onboarding_profile_at: null });
    reads.release();

    await expect(onboardingPathFor(db, user, null, '/app', fakeDeps(OrgRoleName.Owner, 'Acme'))).resolves.toBe('/onboarding/profile?next=%2Fapp');
  });

  it('asks for the name before the profile step', async () => {
    const { db, reads } = fakeDb({ name: null, onboarding_profile_at: null });
    reads.release();
    const noAuthName = { ...user, user_metadata: {} } as unknown as User;

    await expect(onboardingPathFor(db, noAuthName, null, '/app', fakeDeps(OrgRoleName.Owner, 'Acme'))).resolves.toBe('/onboarding?next=%2Fapp');
  });

  it('asks for the team name while the workspace still has the default one', async () => {
    const { db, reads } = fakeDb({ name: 'Ada Lovelace', onboarding_profile_at: '2026-12-01T00:00:00Z' });
    reads.release();

    await expect(onboardingPathFor(db, user, null, '/app', fakeDeps(OrgRoleName.Owner, 'ada'))).resolves.toBe('/onboarding?next=%2Fapp');
  });

  it('lists the memberships while the profile is being read', async () => {
    const { db, reads } = fakeDb({ name: 'Ada Lovelace', onboarding_profile_at: '2026-12-01T00:00:00Z' });
    const deps = fakeDeps(OrgRoleName.Owner, 'Acme');
    const pending = readOnboarding(db, user, null, deps);

    await vi.waitFor(() => expect(reads.started).toContain('name'));
    expect(deps.listMemberships).toHaveBeenCalledTimes(1);
    reads.release();

    await expect(pending).resolves.toMatchObject({ orgId: 'org-1', needsName: false, needsOrg: false });
  });
});
