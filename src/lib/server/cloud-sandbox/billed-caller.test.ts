import { describe, expect, it, vi } from 'vitest';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { billedCaller, PROJECT_HEADER } from './machine-auth-db';

const PROJECT = '44444444-4444-4444-8444-444444444444';
const caller = vi.hoisted(() => ({ db: null as unknown }));

vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.mock('$lib/server/cli-auth', () => ({ openOrg: async () => ({ call: { supabase: caller.db, user: { id: 'ada' }, orgId: 'org-active' } }) }));

const billedAs = async (role: string | null, project?: string): Promise<string | number> => {
  caller.db = fakeDb({
    team_projects: [{ id: PROJECT, org_id: 'org-other', name: 'shop', repo: null, branch: null, personal_of: null }],
    orgs_members: role === null ? [] : [{ org_id: 'org-other', user_id: 'ada', role }]
  });
  const headers = { authorization: 'Bearer token', ...(project && { [PROJECT_HEADER]: project }) };
  const billed = await billedCaller(new Request('https://oh.feega.app/api/v1/ai/v1/messages', { method: 'POST', headers }));

  return billed instanceof Response ? billed.status : billed.orgId;
};

describe('who pays for an answer', () => {
  it("is the project's team, not the team the person looks at", async () => {
    expect(await billedAs('developer', PROJECT)).toBe('org-other');
  });

  it('is nobody when the person may only look at the project or is not in its team', async () => {
    expect(await billedAs('viewer', PROJECT)).toBe(403);
    expect(await billedAs(null, PROJECT)).toBe(403);
  });

  it('is the active team when no project is named', async () => {
    expect(await billedAs('developer')).toBe('org-active');
  });
});
