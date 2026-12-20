import { beforeEach, describe, expect, it, vi } from 'vitest';

const balance = vi.fn();
const debit = vi.fn();
const upstream = vi.fn();

vi.mock('$env/dynamic/private', () => ({ env: { FEEGA_AI_UPSTREAM_KEY: 'sk-upstream-test', FEEGA_AI_UPSTREAM_URL: 'https://upstream.test' } }));
vi.mock('$lib/server/cli-auth', () => ({ openOrg: vi.fn() }));
vi.mock('$lib/server/app-url', () => ({ appOrigin: () => 'https://feega.test' }));
vi.mock('$lib/server/ai-credits/ledger-db', () => ({ creditLedger: () => ({ balance, debit }) }));

import { POST } from './+server';
import { openOrg } from '$lib/server/cli-auth';

const call = (token = 'good') => {
  const url = new URL('https://feega.test/api/v1/ai/v1/messages');

  return (POST as (event: unknown) => Promise<Response>)({
    request: new Request(url, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ model: 'claude-sonnet-4-5', max_tokens: 8, messages: [{ role: 'user', content: 'hi' }] }) }),
    url
  });
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', upstream);
  upstream.mockImplementation(async () => Response.json({ model: 'claude-sonnet-4-5', usage: { input_tokens: 1_000_000, output_tokens: 0 } }));
  debit.mockImplementation(async (_org: string, amount: number) => amount);
  vi.mocked(openOrg).mockResolvedValue({ call: { supabase: {}, user: { id: 'user-1' }, orgId: 'org-1', apiKey: undefined } } as never);
});

describe('POST /api/v1/ai/v1/messages', () => {
  it('turns away a caller without a valid token before touching credits or the upstream', async () => {
    vi.mocked(openOrg).mockResolvedValue({ error: Response.json({ error: 'Invalid or expired token' }, { status: 401 }) } as never);

    expect((await call('bad')).status).toBe(401);
    expect(balance).not.toHaveBeenCalled();
    expect(upstream).not.toHaveBeenCalled();
  });

  it('answers 402 to an org with no credits', async () => {
    balance.mockResolvedValue(0);

    const response = await call();

    expect(response.status).toBe(402);
    expect(await response.json()).toMatchObject({ error: { type: 'insufficient_credits', buy_url: 'https://feega.test/app/settings/billing' } });
    expect(upstream).not.toHaveBeenCalled();
  });

  it('runs the model on the Feega key and debits the caller org', async () => {
    balance.mockResolvedValue(5000);

    const response = await call();
    await response.text();

    expect(upstream).toHaveBeenCalledWith('https://upstream.test/v1/messages', expect.objectContaining({ method: 'POST' }));
    expect(new Headers((upstream.mock.calls[0][1] as RequestInit).headers).get('x-api-key')).toBe('sk-upstream-test');
    expect(balance).toHaveBeenCalledWith('org-1');
    expect(debit).toHaveBeenCalledWith('org-1', expect.any(Number), expect.any(String));
  });
});
