import { describe, expect, it } from 'vitest';
import { fetchCreditPlan, hoursOf } from './credit-plan';

const api = (status: number, body: unknown) => {
  const calls: { url: string; auth: string | null }[] = [];
  const send = async (url: string, init: { headers: Record<string, string> }) => {
    calls.push({ url, auth: init.headers.authorization ?? null });

    return { ok: status < 400, status, headers: new Headers(), json: async () => body };
  };

  return { api: { base: 'https://oh.feega.app', token: 'jwt', send: send as never }, calls };
};

describe('fetchCreditPlan', () => {
  it('asks the server about the org with the bearer token', async () => {
    const { api: ready, calls } = api(200, { data: { orgId: 'o1', canBuy: true, managedOn: 'web' } });

    const plan = await fetchCreditPlan(ready, 'o1');

    expect(calls).toEqual([{ url: 'https://oh.feega.app/api/v1/billing/credit-plan?org=o1', auth: 'Bearer jwt' }]);
    expect(plan).toEqual({ orgId: 'o1', canBuy: true, managedOn: 'web' });
  });

  it('is unknown when the server refuses', async () => {
    expect(await fetchCreditPlan(api(404, { error: 'no_organization' }).api, 'o1')).toBeNull();
  });

  it('is unknown when the network fails', async () => {
    const broken = { base: 'https://oh.feega.app', token: 'jwt', send: (async () => Promise.reject(new Error('offline'))) as never };

    expect(await fetchCreditPlan(broken, 'o1')).toBeNull();
  });
});

describe('hoursOf', () => {
  const costs = { machineHourCredits: 20, smallEditCredits: 2.5, trialCredits: 300, planCredits: {} };

  it('turns credits into machine hours with the server rate', () => {
    expect(hoursOf(costs.trialCredits, costs)).toBe(15);
    expect(hoursOf(1300, costs)).toBe(65);
    expect(hoursOf(3250, costs)).toBe(162);
  });
});
