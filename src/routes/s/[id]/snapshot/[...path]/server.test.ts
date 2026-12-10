import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  env: { RELAY_SIGNING_SECRET: 'relay-secret' } as Record<string, string | undefined>,
  file: vi.fn(),
  session: vi.fn()
}));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$lib/server/cloud/snapshot', async (original) => ({ ...(await original<object>()), snapshotFile: (...args: unknown[]) => mocks.file(...args) }));
vi.mock('$lib/server/cloud/visitor-db', () => ({ visitorDb: () => ({}), visitorSession: (...args: unknown[]) => mocks.session(...args) }));

import { snapshotKeyFor } from '$lib/server/cloud/snapshot-key';
import { GET } from './+server';

const SID = 'abcdefghij';
const CSS = { body: new TextEncoder().encode('p{}'), contentType: 'text/css' };

const get = (path: string, user: { id: string } | null = null) =>
  (GET as never as (event: unknown) => Promise<Response>)({
    params: { id: SID, path },
    locals: { safeGetSession: async () => ({ user }), db: async () => (user ? {} : null) }
  });

beforeEach(() => {
  mocks.file.mockReset().mockResolvedValue(CSS);
  mocks.session.mockReset().mockResolvedValue(null);
});

describe('the snapshot of an ended session', () => {
  it('serves a stylesheet to a request that carries a valid key and no cookie', async () => {
    const key = snapshotKeyFor(SID, 'relay-secret', new Date());

    const response = await get(`k/${key}/styles/0.css`);

    expect(response.status).toBe(200);
    expect(mocks.file).toHaveBeenCalledWith(expect.anything(), SID, 'styles/0.css');
  });

  it('refuses a request with a key made for another session or a stale one', async () => {
    const other = snapshotKeyFor('jihgfedcba', 'relay-secret', new Date());
    const stale = snapshotKeyFor(SID, 'relay-secret', new Date(Date.now() - 3_600_000));

    expect((await get(`k/${other}/styles/0.css`)).status).toBe(401);
    expect((await get(`k/${stale}/styles/0.css`)).status).toBe(401);
    expect(mocks.file).not.toHaveBeenCalled();
  });

  it('still refuses a request with no key and no sign-in', async () => {
    expect((await get('styles/0.css')).status).toBe(401);
  });

  it('serves a signed-in member of the session without a key', async () => {
    mocks.session.mockResolvedValue({ id: SID });

    expect((await get('index.html', { id: 'ada' })).status).toBe(200);
  });
});
