import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ env: {} as Record<string, string>, call: null as unknown }));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$lib/server/cli-auth', () => ({ openOrg: async () => ({ call: mocks.call }) }));

import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { POST } from '../../../routes/api/v1/projects/personal/+server';
import { projectsOf } from './list';

const ORG = 'org-1';
const members = ['ada', 'bob'].map((id) => ({ org_id: ORG, user_id: id, role: 'developer' }));
const ask = () => ({ request: new Request('https://oh.feega.app/api/v1/projects/personal') }) as never;
const as = (db: unknown, id: string, apiKey: unknown = null) => (mocks.call = { supabase: db, user: { id }, orgId: ORG, apiKey });
const idIn = async (response: Response) => ((await response.json()) as { id: string | null }).id;

beforeEach(() => {
  mocks.env.CLOUD_OWN_PROJECTS = '1';
});

describe('the personal space of a person', () => {
  it('does not exist while projects without GitHub are off', async () => {
    delete mocks.env.CLOUD_OWN_PROJECTS;
    as(fakeDb({ orgs_members: members }), 'ada');

    expect((await POST(ask())).status).toBe(404);
  });

  it('is made once per person and never shared', async () => {
    const db = fakeDb({ orgs_members: members, team_projects: [] });
    as(db, 'ada');
    const ada = await idIn(await POST(ask()));
    expect(await idIn(await POST(ask()))).toBe(ada);

    as(db, 'bob');
    expect(await idIn(await POST(ask()))).not.toBe(ada);
    expect(db.tables.team_projects).toHaveLength(2);
  });

  it('is refused to an api key', async () => {
    as(fakeDb({ orgs_members: members }), 'ada', { org_id: ORG });

    expect((await POST(ask())).status).toBe(403);
  });

  it('never shows up in the list of projects', async () => {
    const db = fakeDb({ orgs_members: members, team_projects: [{ id: 'shop', org_id: ORG, name: 'shop', last_opened_at: new Date().toISOString() }] });
    as(db, 'ada');
    await POST(ask());

    expect((await projectsOf(ORG, 'ada', db)).map((entry) => entry.id)).toEqual(['shop']);
  });
});
