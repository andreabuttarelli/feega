import { describe, expect, it } from 'vitest';
import { fetchEntitlement } from './entitlement';

const api = (status: number, body: unknown) => {
  const calls: { url: string; auth: string | null }[] = [];
  const send = async (url: string, init: { headers: Record<string, string> }) => {
    calls.push({ url, auth: init.headers.authorization ?? null });

    return { ok: status < 400, status, headers: new Headers(), json: async () => body };
  };

  return { api: { base: 'https://oh.feega.app', token: 'jwt', send: send as never }, calls };
};

describe('fetchEntitlement', () => {
  it('asks the server about the org with the bearer token', async () => {
    const { api: ready, calls } = api(200, { data: { orgId: 'o1', pro: true, source: 'web', canBuy: true } });

    const entitlement = await fetchEntitlement(ready, 'o1');

    expect(calls).toEqual([{ url: 'https://oh.feega.app/api/v1/billing/entitlement?org=o1', auth: 'Bearer jwt' }]);
    expect(entitlement).toEqual({ orgId: 'o1', pro: true, source: 'web', canBuy: true });
  });

  it('is unknown when the server refuses', async () => {
    expect(await fetchEntitlement(api(404, { error: 'no_organization' }).api, 'o1')).toBeNull();
  });

  it('is unknown when the network fails', async () => {
    const broken = { base: 'https://oh.feega.app', token: 'jwt', send: (async () => Promise.reject(new Error('offline'))) as never };

    expect(await fetchEntitlement(broken, 'o1')).toBeNull();
  });
});
