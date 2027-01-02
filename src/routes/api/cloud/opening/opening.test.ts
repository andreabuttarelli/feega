import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Audience, signToken } from '$lib/server/cloud/token';
import { SandboxState } from '$lib/server/cloud-sandbox/states';

const mocks = vi.hoisted(() => ({
  secret: 'relay-secret',
  db: null as ReturnType<typeof import('$lib/server/cloud/testing/fake-db').fakeDb> | null,
  status: null as Record<string, unknown> | null,
  nowMs: Date.parse('2026-12-23T12:00:00Z')
}));

vi.mock('$lib/server/cloud/relay-key', () => ({ relaySecret: () => mocks.secret }));
vi.mock('$lib/server/cloud/visitor-db', () => ({ visitorDb: () => mocks.db }));
vi.mock('$lib/server/cloud-sandbox/deps', () => ({ sandboxDeps: () => ({ nowMs: () => mocks.nowMs }) }));
vi.mock('$lib/server/cloud-sandbox/service', () => ({ statusOf: async () => mocks.status }));
vi.mock('$lib/server/cloud-chats/picture-deps', () => ({ pictureKey: () => 'test-key' }));

import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { GET } from './+server';

const SID = 'abcdefghij';
const NOW_S = Math.floor(mocks.nowMs / 1000);

const makeToken = (over: Record<string, unknown> = {}) =>
  signToken({ sid: SID, role: 'editor', sub: 'ada', org: 'org-1', aud: Audience.Opening, exp: NOW_S + 60, ...over } as never, mocks.secret);

const call = (token?: string) =>
  (GET as never as (event: { request: Request; url: URL }) => Promise<Response>)({
    url: new URL('https://oh.feega.test/api/cloud/opening'),
    request: new Request('https://oh.feega.test/api/cloud/opening', {
      headers: token ? { authorization: `Bearer ${token}` } : {}
    })
  });

const baseStatus = (over: Record<string, unknown> = {}) => ({
  capStopsAtMs: null,
  stoppedByCap: false,
  saved: null,
  state: SandboxState.Starting,
  sid: SID,
  deadlineMs: null,
  warnInMs: null,
  failedStage: null,
  failedReason: null,
  app: null,
  readiness: null,
  creditsOutUntilMs: null,
  opening: { steps: [{ id: 'fetch', label: 'Getting files', state: 'done' }] },
  ...over
});

afterEach(() => vi.useRealTimers());

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: mocks.nowMs });
  mocks.status = baseStatus();
  mocks.db = fakeDb({
    share_sessions: [{ id: SID, org_id: 'org-1', project_id: 'p1', team_project_id: 'tp1', host_user_id: 'owner-1', project_name: 'Demo', visitor_role: 'editor', visibility: 'org', status: 'live', started_at: '2026-12-23T11:55:00Z', closed_at: null, expires_at: '2026-12-23T23:55:00Z', snapshot_path: null }],
    orgs_members: [{ org_id: 'org-1', user_id: 'ada', role: 'developer' }],
    team_projects: [{ id: 'tp1', org_id: 'org-1', name: 'Demo App' }]
  });
});

describe('GET /api/cloud/opening', () => {
  it('refuses missing, wrong-audience and expired tokens', async () => {
    expect((await call()).status).toBe(401);
    expect((await call(await makeToken({ aud: Audience.Visitor }))).status).toBe(401);
    expect((await call(await makeToken({ exp: NOW_S - 5 }))).status).toBe(401);
  });

  it('refuses a person who is no longer a member or was removed', async () => {
    mocks.db!.tables.orgs_members = [];
    expect((await call(await makeToken())).status).toBe(403);

    mocks.db!.tables.orgs_members = [{ org_id: 'org-1', user_id: 'ada', role: 'developer' }];
    mocks.db!.tables.share_members = [{ session_id: SID, org_id: 'org-1', user_id: 'ada', role: 'editor', removed_at: '2026-12-23T11:59:00Z' }];
    expect((await call(await makeToken())).status).toBe(403);
  });

  it('returns only name, steps, problem and back url', async () => {
    const response = await call(await makeToken());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(body).toEqual({
      name: 'Demo App',
      steps: [{ id: 'fetch', label: 'Getting files', state: 'done' }],
      problem: null,
      pictures: true,
      back: 'https://oh.feega.test/app/sandbox/tp1?problem=1'
    });
  });

  it('gives the new address when the opening started over on another one', async () => {
    mocks.status = baseStatus({ sid: 'bcdefghijk' });

    expect((await (await call(await makeToken())).json()).next).toBe('https://oh.feega.test/s/bcdefghijk');
  });

  it('reports a problem when the project failed or ran out of credits', async () => {
    mocks.status = baseStatus({ state: SandboxState.Failed, failedStage: 'create', failedReason: 'boom' });
    const failed = await (await call(await makeToken())).json();
    expect(failed.problem).toEqual({ message: expect.any(String) });

    mocks.status = baseStatus({ state: SandboxState.Stopped });
    const stopped = await (await call(await makeToken())).json();
    expect(stopped.problem).toEqual({ message: expect.any(String) });

    mocks.status = baseStatus({ creditsOutUntilMs: mocks.nowMs - 1000 });
    const credits = await (await call(await makeToken())).json();
    expect(credits.problem).toEqual({ message: expect.any(String) });
  });
});
