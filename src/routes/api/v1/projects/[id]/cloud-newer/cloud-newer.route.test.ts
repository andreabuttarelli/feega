import { beforeEach, describe, expect, it, vi } from 'vitest';
import { json } from '@sveltejs/kit';

const mocks = vi.hoisted(() => ({ call: null as unknown }));

vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => (mocks.call ? { call: mocks.call } : { error: json({ error: 'Missing or invalid Authorization header' }, { status: 401 }) })
}));

import { fakeDb, type FakeDb } from '$lib/server/cloud/testing/fake-db';
import { COPY_TTL_MS } from '$lib/server/cloud-sandbox/copy';
import { GET } from './+server';

const ORG = 'org-1';
const OTHER_ORG = 'org-2';
const PROJECT = '11111111-1111-4111-8111-111111111111';
const BASE_SHA = 'aaaa1111aaaa1111';
const WORK_SHA = 'bbbb2222bbbb2222';

function seed(over: Record<string, unknown[]> = {}): FakeDb {
  return fakeDb({
    orgs_members: [
      { org_id: ORG, user_id: 'ada', role: 'developer' },
      { org_id: OTHER_ORG, user_id: 'eve', role: 'developer' }
    ],
    team_projects: [{ id: PROJECT, org_id: ORG, name: 'shop', repo: 'acme/shop', created_by: 'ada', personal_of: null }],
    cloud_saved_work: [],
    ...over
  });
}

function as(userId: string, db: FakeDb, orgId = ORG, apiKey: { org_id: string } | null = null) {
  mocks.call = { supabase: db, user: { id: userId }, orgId, apiKey };
}

const SAVED_AT = Date.parse('2027-01-01T10:00:00Z');
const saved = (over: Record<string, unknown>) => ({ project_id: PROJECT, org_id: ORG, base_sha: BASE_SHA, autosave_ref: 'refs/feega/x', last_sha: null, state: { savedAtMs: SAVED_AT }, held: [], visible_branch: null, visible_sha: null, archive_path: null, archive_expires_at: null, ...over });
const copyMadeAt = (atMs: number) => ({ archive_path: 'org-1/shop/copy.tar.gz', archive_expires_at: new Date(atMs + COPY_TTL_MS).toISOString() });

const ask = (id = PROJECT) => GET({ request: new Request(`https://oh.feega.app/api/v1/projects/${id}/cloud-newer`), params: { id } } as never);

beforeEach(() => {
  mocks.call = null;
});

describe('GET /api/v1/projects/:id/cloud-newer', () => {
  it('answers 401 without credentials', async () => {
    expect((await ask()).status).toBe(401);
  });

  it('tells a member when Cloud holds unsaved work', async () => {
    const db = seed({
      cloud_saved_work: [saved({ last_sha: WORK_SHA })]
    });
    as('ada', db);

    const response = await ask();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ newer: true, rev: WORK_SHA, path: `/app/sandbox/${PROJECT}` });
  });

  it('tells a member when a private copy is unsaved', async () => {
    const db = seed({
      cloud_saved_work: [saved(copyMadeAt(SAVED_AT))]
    });
    as('ada', db);

    const response = await ask();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ newer: true, rev: String(SAVED_AT), path: `/app/sandbox/${PROJECT}` });
  });

  it('answers 404 for a stranger outside the org', async () => {
    const db = seed({
      cloud_saved_work: [saved({ last_sha: WORK_SHA })]
    });
    as('eve', db, OTHER_ORG);

    expect((await ask()).status).toBe(404);
  });

  it('answers 404 for a hidden personal project of another member', async () => {
    const db = seed({
      team_projects: [{ id: PROJECT, org_id: ORG, name: 'mine', repo: 'acme/mine', created_by: 'grace', personal_of: 'grace' }],
      cloud_saved_work: [saved({ last_sha: WORK_SHA })]
    });
    as('ada', db);

    expect((await ask()).status).toBe(404);
  });

  it('answers newer false when there is no saved work row', async () => {
    as('ada', seed());

    const response = await ask();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ newer: false, rev: null, path: `/app/sandbox/${PROJECT}` });
  });

  it('answers newer false when the work is already saved to GitHub', async () => {
    const db = seed({
      cloud_saved_work: [saved({ last_sha: WORK_SHA, visible_sha: WORK_SHA, visible_branch: 'feega/shop' })]
    });
    as('ada', db);

    const response = await ask();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ newer: false, rev: null, path: `/app/sandbox/${PROJECT}` });
  });

  it('tells of a private copy made after the save to GitHub, not of one made before', async () => {
    const onGithub = { last_sha: WORK_SHA, visible_sha: WORK_SHA, visible_branch: 'feega/shop' };
    as('ada', seed({ cloud_saved_work: [saved({ ...onGithub, ...copyMadeAt(SAVED_AT) })] }));
    expect(await (await ask()).json()).toMatchObject({ newer: true });

    as('ada', seed({ cloud_saved_work: [saved({ ...onGithub, ...copyMadeAt(SAVED_AT - 60_000) })] }));
    expect(await (await ask()).json()).toMatchObject({ newer: false });
  });

  it('answers 404 to a key of another team', async () => {
    as('ada', seed({ cloud_saved_work: [saved({ last_sha: WORK_SHA })] }), OTHER_ORG, { org_id: OTHER_ORG });

    expect((await ask()).status).toBe(404);
  });
});
