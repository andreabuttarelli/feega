import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';

const mocks = vi.hoisted(() => ({
  offered: true,
  caller: { orgId: 'org-1', userId: 'ada' as string | null, projectId: null as string | null, db: null as unknown },
  forwarded: [] as { body: Record<string, any>; orgId: string; user: string | null; projectId: string | null }[],
  replies: [] as string[]
}));

const PROJECT = '11111111-1111-1111-1111-111111111111';

vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.mock('$lib/server/cloud-sandbox/machine-auth-db', () => ({ billedCaller: async () => mocks.caller }));
vi.mock('$lib/server/cloud-sandbox/edit-gate', () => ({ refusalOf: async () => null }));
vi.mock('$lib/server/cloud-sandbox/deps', () => ({ sandboxDeps: () => null }));
vi.mock('$lib/server/web-boards/handlers', () => ({ snapshotOf: async () => Promise.reject(new Error('not used')) }));
vi.mock('$lib/server/ai-credits/proxy-env', () => ({
  offered: () => mocks.offered,
  notOffered: () => Response.json({ type: 'error', error: { type: 'not_found_error', message: 'Feega models are not available.' } }, { status: 404 }),
  proxyDeps: (_request: Request, _url: URL, user: string | null, projectId: string | null) => ({ user, projectId })
}));
vi.mock('$lib/server/ai-credits/messages-proxy', () => ({
  forwardMessages: async (request: Request, orgId: string, deps: { user: string | null; projectId: string | null }) => {
    mocks.forwarded.push({ body: JSON.parse(await request.text()), orgId, user: deps.user, projectId: deps.projectId });
    const reply = mocks.replies.shift() ?? 'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Hi"}}\n\ndata: {"type":"message_stop"}\n\n';

    return new Response(reply, { status: 200, headers: { 'content-type': 'text/event-stream' } });
  }
}));

import { POST } from './+server';

const call = (body: unknown) =>
  (POST as never as (event: { request: Request; url: URL }) => Promise<Response>)({
    url: new URL('https://oh.feega.test/api/v1/ai/direct'),
    request: new Request('https://oh.feega.test/api/v1/ai/direct', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body)
    })
  });

beforeEach(() => {
  mocks.offered = true;
  mocks.caller = { orgId: 'org-1', userId: 'ada', projectId: null, db: fakeDb({}) };
  mocks.forwarded = [];
  mocks.replies = [];
});

describe('POST /api/v1/ai/direct', () => {
  it('answers without board tools when there is no project', async () => {
    const turns = [{ role: 'user', content: 'hello' }];
    const response = await call({ turns });
    const text = await response.text();

    expect(response.status).toBe(200);
    expect(text).toContain('"text":"Hi"');
    expect(text).toContain('message_stop');
    expect(mocks.forwarded).toHaveLength(1);
    expect(mocks.forwarded[0].orgId).toBe('org-1');
    expect(mocks.forwarded[0].user).toBe('ada');
    expect(mocks.forwarded[0].projectId).toBeNull();
    expect(mocks.forwarded[0].body.messages).toEqual(turns);
    expect(mocks.forwarded[0].body.tools).toEqual([expect.objectContaining({ name: 'start_work' })]);
  });

  it('refuses bad turns before calling the model', async () => {
    const response = await call({ turns: [] });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'invalid_turns' });
    expect(mocks.forwarded).toEqual([]);
  });

  it('answers happy path with board tools for a project', async () => {
    const turns = [{ role: 'user', content: 'make a board' }];
    mocks.caller = {
      orgId: 'org-1',
      userId: 'ada',
      projectId: PROJECT,
      db: fakeDb({ team_projects: [{ id: PROJECT, org_id: 'org-1', name: 'Shop', repo: null, branch: null, personal_of: null }] })
    };
    mocks.replies = ['data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Done"}}\n\ndata: {"type":"message_stop"}\n\n'];

    const response = await call({ turns });
    const text = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/event-stream');
    expect(text).toContain('"text":"Done"');
    expect(text).toContain('message_stop');
    expect(mocks.forwarded).toHaveLength(1);
    expect(mocks.forwarded[0]).toMatchObject({ orgId: 'org-1', user: 'ada', projectId: PROJECT });
    expect(mocks.forwarded[0].body.messages).toEqual(turns);
    expect(mocks.forwarded[0].body.tools.map((tool: { name: string }) => tool.name)).toEqual(['board_list', 'board_read', 'board_create', 'board_add', 'board_update', 'board_remove', 'start_work']);
    expect(mocks.forwarded[0].body.system).toContain('boards');
  });

  it('returns not offered when AI is unavailable', async () => {
    mocks.offered = false;
    const response = await call({ turns: [{ role: 'user', content: 'hi' }] });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ type: 'error', error: { type: 'not_found_error', message: 'Feega models are not available.' } });
  });
});
