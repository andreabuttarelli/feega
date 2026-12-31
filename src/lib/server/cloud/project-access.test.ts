import { describe, expect, it, vi } from 'vitest';
import { OrgAction } from '$lib/org-roles';
import { fakeDb } from './testing/fake-db';
import { openProject } from './project-access';

const ID = '44444444-4444-4444-8444-444444444444';
const caller = vi.hoisted(() => ({ id: 'ada', db: null as unknown }));

vi.mock('$lib/server/cli-auth', () => ({ openOrg: async () => ({ call: { supabase: caller.db, user: { id: caller.id }, orgId: 'org-1' } }) }));

const row = (personalOf: string | null) => ({ id: ID, org_id: 'org-1', name: 'mine', repo: null, branch: null, personal_of: personalOf });

async function openAs(person: string, personalOf: string | null): Promise<number> {
  caller.id = person;
  caller.db = fakeDb({ team_projects: [row(personalOf)], orgs_members: ['ada', 'bob'].map((user_id) => ({ org_id: 'org-1', user_id, role: 'owner' })) });
  const opened = await openProject('token', ID, OrgAction.Edit);

  return opened instanceof Response ? opened.status : 200;
}

describe('opening a project by its id', () => {
  it.each([
    ['ada', null, 200],
    ['bob', null, 200],
    ['ada', 'ada', 200],
    ['bob', 'ada', 404]
  ])('%s opens a project personal to %s: %i', async (person, personalOf, status) => {
    expect(await openAs(person, personalOf)).toBe(status);
  });
});
