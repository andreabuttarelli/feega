import { describe, expect, it, vi } from 'vitest';
import { sealPicture } from '$lib/server/cloud-chats/seal';

const KEY = 'test-cloud-chats-secret-key-0123456789';
const PROJECT = '20000000-0000-4000-8000-000000000001';
const AUTHOR = '40000000-0000-4000-8000-000000000001';
const PICTURE = '50000000-0000-4000-8000-000000000001';
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

const mocks = vi.hoisted(() => ({ key: 'test-cloud-chats-secret-key-0123456789', caller: null as unknown, row: null as unknown }));

vi.mock('$lib/server/cloud/opening-caller', () => ({ openingCaller: async () => mocks.caller }));
vi.mock('$lib/server/cloud-chats/picture-deps', () => ({
  pictureKey: () => mocks.key,
  pictureStore: () => ({ find: async () => mocks.row })
}));

import { GET } from './+server';

const future = () => new Date(Date.now() + 60_000).toISOString();
const past = () => new Date(Date.now() - 60_000).toISOString();
const caller = (status: string, expires_at: string) => ({
  claims: { sub: AUTHOR },
  projectId: PROJECT,
  session: { status, expires_at }
});
const get = (who: unknown) => {
  mocks.caller = who;

  return (GET as never as (event: { request: Request; params: { id: string } }) => Promise<Response>)({
    request: new Request('https://oh.test/api/cloud/pictures/x'),
    params: { id: PICTURE }
  });
};

describe('GET /api/cloud/pictures/[id]', () => {
  it('returns the picture for a live session and not found when the session is closed or expired', async () => {
    mocks.row = { id: PICTURE, projectId: PROJECT, authorId: AUTHOR, mimeType: 'image/png', sealed: sealPicture(PNG, KEY, { projectId: PROJECT, authorId: AUTHOR, pictureId: PICTURE }) };

    const live = await get(caller('live', future()));
    expect(live.status).toBe(200);
    expect([...new Uint8Array(await live.arrayBuffer())]).toEqual([...PNG]);

    for (const who of [caller('closed', future()), caller('live', past())]) {
      const response = await get(who);
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ error: 'not_found' });
    }
  });
});
