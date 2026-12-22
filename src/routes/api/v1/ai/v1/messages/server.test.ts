import { beforeEach, describe, expect, it, vi } from 'vitest';

const { reserve, settle, release, markForwarded, upstream } = vi.hoisted(() => ({ reserve: vi.fn(), settle: vi.fn(), release: vi.fn(), markForwarded: vi.fn(), upstream: vi.fn() }));
const privateEnv = vi.hoisted(() => ({}) as Record<string, string>);

vi.mock('$env/dynamic/private', () => ({ env: privateEnv }));
vi.mock('$lib/server/cli-auth', () => ({ openOrg: vi.fn() }));
vi.mock('$lib/server/app-url', () => ({ appOrigin: () => 'https://feega.test' }));
vi.mock('$lib/server/ai-credits/ledger-db', () => ({ creditLedger: () => ({ reserve, settle, release, markForwarded }) }));

import { POST } from './+server';
import { POST as COUNT } from './count_tokens/+server';
import { openOrg } from '$lib/server/cli-auth';

const MODEL = 'claude-sonnet-5-6';

const call = (handler: typeof POST | typeof COUNT = POST, token = 'good') => {
  const url = new URL('https://feega.test/api/v1/ai/v1/messages');

  return (handler as (event: unknown) => Promise<Response>)({
    request: new Request(url, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ model: MODEL, max_tokens: 8, messages: [{ role: 'user', content: 'hi' }] }) }),
    url
  });
};

const switchOn = () => Object.assign(privateEnv, { FEEGA_AI_ENABLED: '1', FEEGA_AI_UPSTREAM_KEY: 'sk-upstream-test', FEEGA_AI_UPSTREAM_URL: 'https://upstream.test' });

beforeEach(() => {
  vi.clearAllMocks();
  Object.keys(privateEnv).forEach((key) => delete privateEnv[key]);
  switchOn();
  vi.stubGlobal('fetch', upstream);
  upstream.mockImplementation(async () => Response.json({ model: MODEL, usage: { input_tokens: 1_000_000, output_tokens: 0 } }));
  reserve.mockResolvedValue('ok');
  settle.mockResolvedValue(1);
  release.mockResolvedValue(undefined);
  markForwarded.mockResolvedValue(undefined);
  vi.mocked(openOrg).mockResolvedValue({ call: { supabase: {}, user: { id: 'user-1' }, orgId: 'org-1', apiKey: undefined } } as never);
});

describe('POST /api/v1/ai/v1/messages', () => {
  it('turns away a caller without a valid token before touching credits or the upstream', async () => {
    vi.mocked(openOrg).mockResolvedValue({ error: Response.json({ error: 'Invalid or expired token' }, { status: 401 }) } as never);

    expect((await call(POST, 'bad')).status).toBe(401);
    expect(reserve).not.toHaveBeenCalled();
    expect(upstream).not.toHaveBeenCalled();
  });

  it('answers 402 to an org with no credits', async () => {
    reserve.mockResolvedValue('insufficient');

    const response = await call();

    expect(response.status).toBe(402);
    expect(await response.json()).toMatchObject({ error: { type: 'insufficient_credits', buy_url: 'https://feega.test/app/settings/billing' } });
    expect(upstream).not.toHaveBeenCalled();
  });

  it('runs the model on the Feega key for the caller org and person, and settles it', async () => {
    const response = await call();
    await response.text();

    expect(upstream).toHaveBeenCalledWith('https://upstream.test/v1/messages', expect.objectContaining({ method: 'POST' }));
    expect(new Headers((upstream.mock.calls[0][1] as RequestInit).headers).get('x-api-key')).toBe('sk-upstream-test');
    expect(reserve).toHaveBeenCalledWith(expect.objectContaining({ orgId: 'org-1', userId: 'user-1', model: MODEL }));
    expect(settle).toHaveBeenCalledWith(expect.any(String), expect.any(Number));
  });

  it('is not there at all while the switch is off, even before looking at the token', async () => {
    delete privateEnv.FEEGA_AI_ENABLED;

    const response = await call();

    expect(response.status).toBe(404);
    expect(openOrg).not.toHaveBeenCalled();
    expect(upstream).not.toHaveBeenCalled();
  });

  it('is not there when the upstream key is missing', async () => {
    delete privateEnv.FEEGA_AI_UPSTREAM_KEY;

    expect((await call()).status).toBe(404);
  });
});

describe('POST /api/v1/ai/v1/messages/count_tokens', () => {
  it('passes the count on without reserving or settling anything', async () => {
    upstream.mockImplementation(async () => Response.json({ input_tokens: 9 }));

    const response = await call(COUNT);

    expect(await response.json()).toEqual({ input_tokens: 9 });
    expect(upstream).toHaveBeenCalledWith('https://upstream.test/v1/messages/count_tokens', expect.anything());
    expect(reserve).not.toHaveBeenCalled();
    expect(settle).not.toHaveBeenCalled();
  });

  it('needs a valid token and the switch on', async () => {
    vi.mocked(openOrg).mockResolvedValue({ error: Response.json({}, { status: 401 }) } as never);
    expect((await call(COUNT, 'bad')).status).toBe(401);

    delete privateEnv.FEEGA_AI_ENABLED;
    expect((await call(COUNT)).status).toBe(404);
  });
});
