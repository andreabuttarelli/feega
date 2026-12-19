import { describe, expect, it } from 'vitest';
import { AiFailure, AiRequestError } from './errors';
import { LimitReset } from './ports';
import { openRouterKeys } from './openrouter-client';

const MANAGEMENT_KEY = 'sk-or-management-secret';

type Call = { url: string; init: RequestInit };

function stubFetch(status: number, body: unknown) {
  const calls: Call[] = [];
  const fetcher = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });

    return new Response(JSON.stringify(body), { status });
  }) as unknown as typeof fetch;

  return { calls, fetcher };
}

const data = { hash: 'h1', limit: 3, limit_remaining: 2.5, usage: 0.5, disabled: false };

describe('openRouterKeys', () => {
  it('creates a key with the management bearer and returns the raw key once', async () => {
    const { calls, fetcher } = stubFetch(200, { data, key: 'sk-or-new' });

    const created = await openRouterKeys({ managementKey: MANAGEMENT_KEY, fetch: fetcher }).create({ name: 'n', limit: 3, limitReset: LimitReset.Monthly });

    expect(calls[0].url).toBe('https://openrouter.ai/api/v1/keys');
    expect(calls[0].init.method).toBe('POST');
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe(`Bearer ${MANAGEMENT_KEY}`);
    expect(JSON.parse(calls[0].init.body as string)).toEqual({ name: 'n', limit: 3, limit_reset: 'monthly' });
    expect(created).toEqual({ hash: 'h1', key: 'sk-or-new', limit: 3, remaining: 2.5, usage: 0.5, disabled: false });
  });

  it('reads a key by hash', async () => {
    const { calls, fetcher } = stubFetch(200, { data });

    const read = await openRouterKeys({ managementKey: MANAGEMENT_KEY, fetch: fetcher }).read('h1');

    expect(calls[0].url).toBe('https://openrouter.ai/api/v1/keys/h1');
    expect(read.remaining).toBe(2.5);
  });

  it('patches disabled and limit', async () => {
    const { calls, fetcher } = stubFetch(200, { data: { ...data, disabled: true } });

    const updated = await openRouterKeys({ managementKey: MANAGEMENT_KEY, fetch: fetcher }).update('h1', { disabled: true, limit: 8 });

    expect(calls[0].init.method).toBe('PATCH');
    expect(JSON.parse(calls[0].init.body as string)).toEqual({ disabled: true, limit: 8 });
    expect(updated.disabled).toBe(true);
  });

  it('throws a mapped failure carrying neither the body nor any key', async () => {
    const body = { error: { code: 403, message: `limit hit for ${MANAGEMENT_KEY}`, metadata: { limit_source: 'openrouter_key_limit' } } };
    const { fetcher } = stubFetch(403, body);

    const failure = await openRouterKeys({ managementKey: MANAGEMENT_KEY, fetch: fetcher }).read('h1').catch((error) => error);

    expect(failure).toBeInstanceOf(AiRequestError);
    expect(failure.failure).toBe(AiFailure.OutOfCredits);
    expect(failure.message).not.toContain(MANAGEMENT_KEY);
  });

  it('maps a 503 to provider down', async () => {
    const { fetcher } = stubFetch(503, {});

    const failure = await openRouterKeys({ managementKey: MANAGEMENT_KEY, fetch: fetcher }).read('h1').catch((error) => error);

    expect(failure.failure).toBe(AiFailure.ProviderDown);
  });
});
