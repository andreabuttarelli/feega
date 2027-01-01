import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { createFakeStore } from '$lib/server/cloud-chats/fake-store';
import { sealPicture } from '$lib/server/cloud-chats/seal';

const mocks = vi.hoisted(() => ({
  key: 'test-cloud-chats-secret-key-0123456789' as string | undefined,
  pictures: null as ReturnType<typeof createFakeStore> | null,
  forwarded: [] as { messages: unknown[]; body: Record<string, unknown> }[]
}));

const PROJECT = '11111111-1111-1111-1111-111111111111';
const ADA = '40000000-0000-4000-8000-000000000001';
const P1 = '50000000-0000-4000-8000-000000000001';
const P2 = '50000000-0000-4000-8000-000000000002';
const P3 = '50000000-0000-4000-8000-000000000003';
const P4 = '50000000-0000-4000-8000-000000000004';
const BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.mock('$lib/server/cloud-sandbox/machine-auth-db', () => ({
  billedCaller: async () => ({ orgId: 'org-1', userId: ADA, projectId: PROJECT, db: fakeDb({ team_projects: [{ id: PROJECT, org_id: 'org-1', name: 'Shop', repo: null, branch: null, personal_of: null }] }) })
}));
vi.mock('$lib/server/cloud-sandbox/edit-gate', () => ({ refusalOf: async () => null }));
vi.mock('$lib/server/cloud-sandbox/deps', () => ({ sandboxDeps: () => null }));
vi.mock('$lib/server/web-boards/handlers', () => ({ snapshotOf: async () => Promise.reject(new Error('not used')) }));
vi.mock('$lib/server/ai-credits/proxy-env', () => ({
  offered: () => true,
  notOffered: () => Response.json({ type: 'error', error: { type: 'not_found_error', message: 'Feega models are not available.' } }, { status: 404 }),
  proxyDeps: (_request: Request, _url: URL, user: string | null, projectId: string | null) => ({ user, projectId })
}));
vi.mock('$lib/server/ai-credits/messages-proxy', () => ({
  forwardMessages: async (request: Request, orgId: string, deps: { user: string | null; projectId: string | null }) => {
    const body = JSON.parse(await request.text());
    mocks.forwarded.push({ messages: body.messages, body: { ...body, orgId, user: deps.user, projectId: deps.projectId } });

    return new Response('data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Hi"}}\n\ndata: {"type":"message_stop"}\n\n', { status: 200, headers: { 'content-type': 'text/event-stream' } });
  }
}));
vi.mock('$lib/server/cloud-chats/picture-deps', () => ({
  pictureKey: () => mocks.key,
  pictureStore: () => mocks.pictures!.pictureStore
}));

import { POST } from './+server';

const call = (body: unknown, headers: Record<string, string> = {}) =>
  (POST as never as (event: { request: Request; url: URL }) => Promise<Response>)({
    url: new URL('https://oh.feega.test/api/v1/ai/direct'),
    request: new Request('https://oh.feega.test/api/v1/ai/direct', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body)
    })
  });

const pictureTurn = (id: string, text = 'look') => ({
  role: 'user' as const,
  content: [
    { type: 'text' as const, text },
    { type: 'image' as const, id }
  ]
});

const seed = async (id: string, authorId = ADA) => {
  await mocks.pictures!.pictureStore.insert({
    id,
    orgId: 'org-1',
    projectId: PROJECT,
    authorId,
    mimeType: 'image/png' as never,
    sealed: sealPicture(BYTES, mocks.key!, { projectId: PROJECT, authorId, pictureId: id }),
    nowIso: '2027-01-01T12:00:00.000Z'
  });
};

beforeEach(() => {
  mocks.key = 'test-cloud-chats-secret-key-0123456789';
  mocks.pictures = createFakeStore();
  mocks.forwarded = [];
});

describe('POST /api/v1/ai/direct with pictures', () => {
  it('reads uploaded pictures for the caller and sends image blocks to the model', async () => {
    await seed(P1);
    const response = await call({ turns: [pictureTurn(P1, 'what is this?')] });
    await response.text();

    expect(response.status).toBe(200);
    expect(mocks.forwarded).toHaveLength(1);
    expect(mocks.forwarded[0].messages).toEqual([
      {
        role: 'user',
        content: [
          { type: 'text', text: 'what is this?' },
          { type: 'image', source: { type: 'base64', media_type: 'image/png', data: BYTES.toString('base64') } }
        ]
      }
    ]);
  });

  it('replaces pictures in older user messages with the word picture', async () => {
    for (const id of [P1, P2, P3, P4]) {
      await seed(id);
    }
    const turns = [pictureTurn(P1, 'one'), { role: 'assistant', content: 'a' }, pictureTurn(P2, 'two'), { role: 'assistant', content: 'b' }, pictureTurn(P3, 'three'), { role: 'assistant', content: 'c' }, pictureTurn(P4, 'four')];
    const response = await call({ turns });
    await response.text();

    expect(response.status).toBe(200);
    const messages = mocks.forwarded[0].messages as { content: { type: string; text?: string }[] }[];
    expect(messages[0].content[1]).toEqual({ type: 'text', text: '[picture]' });
    expect(messages[2].content[1].type).toBe('image');
  });

  it('answers not found for a picture of another person or another project', async () => {
    await seed(P1, '40000000-0000-4000-8000-000000000002');
    const response = await call({ turns: [pictureTurn(P1)] });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'not_found' });
    expect(mocks.forwarded).toEqual([]);
  });

  it('is not offered without CLOUD_CHATS_KEY', async () => {
    await seed(P1);
    mocks.key = undefined;
    const response = await call({ turns: [pictureTurn(P1)] });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'not_offered' });
    expect(mocks.forwarded).toEqual([]);
  });

  it('checks the body limit before parsing', async () => {
    const response = await call({ turns: [{ role: 'user', content: 'a'.repeat(4_500_000) }] });

    expect(response.status).toBe(413);
    expect(mocks.forwarded).toEqual([]);
  });
});
