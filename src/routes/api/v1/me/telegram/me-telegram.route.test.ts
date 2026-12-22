import { beforeEach, describe, expect, it, vi } from 'vitest';
import { json } from '@sveltejs/kit';

const mocks = vi.hoisted(() => ({ call: null as unknown, env: {} as Record<string, string | undefined> }));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => (mocks.call ? { call: mocks.call } : { error: json({ error: 'Missing or invalid Authorization header' }, { status: 401 }) })
}));

import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { memoryTokens } from '$lib/server/telegram/memory-tokens';

const store = memoryTokens();
vi.mock('$lib/server/telegram/links-db', () => ({ dbTokens: () => store }));

import { redeemLinkToken } from '$lib/server/telegram/link-token';
import { DELETE, GET, POST } from './+server';

const ORG = 'org-1';
const request = (method: string) => ({ request: new Request('https://x.test/api/v1/me/telegram', { method }) }) as never;
const as = (userId: string, links: Record<string, unknown>[] = []) => void (mocks.call = { supabase: fakeDb({ telegram_links: links }), user: { id: userId }, orgId: ORG });

beforeEach(() => {
  mocks.call = null;
  mocks.env.TELEGRAM_BOT_USERNAME = 'feega_test_bot';
  store.rows.clear();
});

describe('/api/v1/me/telegram', () => {
  it('refuses a call without a session', async () => {
    expect((await POST(request('POST'))).status).toBe(401);
  });

  it('hands out a t.me link whose token links the caller to the active org', async () => {
    as('ada');

    const response = await POST(request('POST'));
    const { url, expiresIn } = await response.json();
    const token = new URL(url).searchParams.get('start')!;

    expect(response.status).toBe(201);
    expect(url.startsWith('https://t.me/feega_test_bot?start=')).toBe(true);
    expect(expiresIn).toBe(600);
    expect(await redeemLinkToken(store, token, new Date())).toEqual({ orgId: ORG, userId: 'ada' });
  });

  it('says so when the bot is not configured', async () => {
    as('ada');
    mocks.env.TELEGRAM_BOT_USERNAME = undefined;

    expect((await POST(request('POST'))).status).toBe(503);
  });

  it('reports whether the caller is connected', async () => {
    as('ada', [{ user_id: 'ada', org_id: ORG, telegram_user_id: 9, chat_id: 9 }]);

    expect(await (await GET(request('GET'))).json()).toEqual({ connected: true, configured: true });
  });

  it('reports connected when the caller is linked in two orgs', async () => {
    as('ada', [{ user_id: 'ada', org_id: ORG, telegram_user_id: 9, chat_id: 9 }, { user_id: 'ada', org_id: 'org-2', telegram_user_id: 10, chat_id: 10 }]);

    const response = await GET(request('GET'));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ connected: true, configured: true });
  });

  it('reports not connected in an org where the caller has no link', async () => {
    as('ada', [{ user_id: 'ada', org_id: 'org-2', telegram_user_id: 10, chat_id: 10 }]);

    expect(await (await GET(request('GET'))).json()).toEqual({ connected: false, configured: true });
  });

  it('disconnects only the caller', async () => {
    as('ada', [{ user_id: 'ada', org_id: ORG, telegram_user_id: 9, chat_id: 9 }, { user_id: 'bob', org_id: ORG, telegram_user_id: 8, chat_id: 8 }]);
    const { supabase } = mocks.call as { supabase: ReturnType<typeof fakeDb> };

    await DELETE(request('DELETE'));

    expect(supabase.tables.telegram_links.map((row) => row.user_id)).toEqual(['bob']);
  });
});
