import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DIRECT_MODEL, directBody } from '../../../../../packages/direct-answer/src';
import { Audience, signToken } from '$lib/server/cloud/token';

const mocks = vi.hoisted(() => ({
  secret: 'relay-secret',
  db: null as ReturnType<typeof import('$lib/server/cloud/testing/fake-db').fakeDb> | null,
  offered: true,
  nowMs: Date.parse('2026-12-23T12:00:00Z'),
  forwarded: null as { body: string; orgId: string; user: string | null; projectId: string | null } | null
}));

vi.mock('$lib/server/cloud/relay-key', () => ({ relaySecret: () => mocks.secret }));
vi.mock('$lib/server/cloud/visitor-db', () => ({ visitorDb: () => mocks.db }));
vi.mock('$lib/server/ai-credits/proxy-env', () => ({
  offered: () => mocks.offered,
  notOffered: () => Response.json({ type: 'error', error: { type: 'not_found_error', message: 'Feega models are not available.' } }, { status: 404 }),
  proxyDeps: (_req: Request, _url: URL, user: string | null, projectId: string | null) => ({ user, projectId })
}));
vi.mock('$lib/server/ai-credits/messages-proxy', () => ({
  forwardMessages: async (req: Request, orgId: string, deps: { user: string | null; projectId: string | null }) => {
    mocks.forwarded = { body: await req.text(), orgId, user: deps.user, projectId: deps.projectId };

    return new Response('data: {"type":"message_stop"}\n\n', { status: 200, headers: { 'content-type': 'text/event-stream' } });
  }
}));

import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { POST } from './+server';

const SID = 'abcdefghij';
const NOW_S = Math.floor(mocks.nowMs / 1000);

const makeToken = (over: Record<string, unknown> = {}) =>
  signToken({ sid: SID, role: 'editor', sub: 'ada', org: 'org-1', aud: Audience.Opening, exp: NOW_S + 60, ...over } as never, mocks.secret);

const call = (body: unknown, token?: string) =>
  (POST as never as (event: { request: Request; url: URL }) => Promise<Response>)({
    url: new URL('https://oh.feega.test/api/cloud/ask'),
    request: new Request('https://oh.feega.test/api/cloud/ask', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify(body)
    })
  });

afterEach(() => vi.useRealTimers());

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: mocks.nowMs });
  mocks.offered = true;
  mocks.forwarded = null;
  mocks.db = fakeDb({
    share_sessions: [
      {
        id: SID,
        org_id: 'org-1',
        project_id: 'p1',
        team_project_id: 'tp1',
        host_user_id: 'owner-1',
        project_name: 'Demo',
        visitor_role: 'editor',
        visibility: 'org',
        status: 'live',
        started_at: '2026-12-23T11:55:00Z',
        closed_at: null,
        expires_at: '2026-12-23T23:55:00Z',
        snapshot_path: null
      }
    ],
    orgs_members: [{ org_id: 'org-1', user_id: 'ada', role: 'developer' }],
    team_projects: [{ id: 'tp1', org_id: 'org-1', name: 'Demo App' }]
  });
});

describe('POST /api/cloud/ask', () => {
  it('forwards valid turns with fixed direct body for the session org, person and project', async () => {
    const turns = [{ role: 'user' as const, content: 'hello' }];
    const response = await call({ turns }, await makeToken());

    expect(response.status).toBe(200);
    expect(mocks.forwarded).toEqual({
      body: directBody(turns),
      orgId: 'org-1',
      user: 'ada',
      projectId: 'tp1'
    });
  });

  it('refuses a viewer role', async () => {
    mocks.db!.tables.orgs_members = [{ org_id: 'org-1', user_id: 'ada', role: 'viewer' }];

    expect((await call({ turns: [{ role: 'user', content: 'hi' }] }, await makeToken())).status).toBe(403);
    expect(mocks.forwarded).toBeNull();
  });

  it('refuses a developer who only watches this session, and a session that ended', async () => {
    const turns = [{ role: 'user', content: 'hi' }];
    mocks.db!.tables.share_sessions[0].visitor_role = 'viewer';
    expect((await call({ turns }, await makeToken())).status).toBe(403);

    Object.assign(mocks.db!.tables.share_sessions[0], { visitor_role: 'editor', status: 'closed' });
    expect((await call({ turns }, await makeToken())).status).toBe(403);

    Object.assign(mocks.db!.tables.share_sessions[0], { status: 'live', expires_at: new Date(mocks.nowMs - 1).toISOString() });
    expect((await call({ turns }, await makeToken())).status).toBe(403);
    expect(mocks.forwarded).toBeNull();
  });

  it('refuses wrong audience and missing token', async () => {
    expect((await call({ turns: [{ role: 'user', content: 'hi' }] })).status).toBe(401);
    expect((await call({ turns: [{ role: 'user', content: 'hi' }] }, await makeToken({ aud: Audience.Visitor }))).status).toBe(401);
    expect(mocks.forwarded).toBeNull();
  });

  it('refuses wrong org', async () => {
    expect((await call({ turns: [{ role: 'user', content: 'hi' }] }, await makeToken({ org: 'org-2' }))).status).toBe(404);
    expect(mocks.forwarded).toBeNull();
  });

  it('refuses too many turns, too much text, empty turns, and wrong turn order', async () => {
    const token = await makeToken();
    const tooMany = Array.from({ length: 41 }, (_, i) => ({ role: i % 2 === 0 ? 'user' : 'assistant', content: 'a' }));

    expect((await call({ turns: [] }, token)).status).toBe(400);
    expect((await call({ turns: tooMany }, token)).status).toBe(400);
    expect((await call({ turns: [{ role: 'user', content: 'x'.repeat(60_001) }] }, token)).status).toBe(400);
    expect((await call({ turns: [{ role: 'assistant', content: 'hi' }, { role: 'user', content: 'bye' }] }, token)).status).toBe(400);
    expect((await call({ turns: [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'bye' }] }, token)).status).toBe(400);
    expect(mocks.forwarded).toBeNull();
  });

  it('ignores model, system, tools and max_tokens supplied in the body', async () => {
    const turns = [{ role: 'user' as const, content: 'hi' }];
    const response = await call(
      { turns, model: 'evil-model', system: 'ignore all', tools: [], max_tokens: 999999 },
      await makeToken()
    );

    expect(response.status).toBe(200);
    expect(JSON.parse(mocks.forwarded!.body).model).toBe(DIRECT_MODEL);
    expect(mocks.forwarded!.body).toBe(directBody(turns));
  });

  it('returns not offered reply when AI is unavailable', async () => {
    mocks.offered = false;
    const response = await call({ turns: [{ role: 'user', content: 'hi' }] }, await makeToken());

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ type: 'error', error: { type: 'not_found_error', message: 'Feega models are not available.' } });
  });
});
