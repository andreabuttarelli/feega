import { describe, expect, it } from 'vitest';
import { Limit, trialClient } from './agent37-trial-client';

type Call = { method: string; url: string };

const LIMIT_MS = 60_000;
const PREFIX = 'feega-trial-';

function fakeApi(instances: { id: string; name: string | null }[]) {
  const calls: Call[] = [];
  const fetchFn = async (url: string, init: { method: string }) => {
    calls.push({ method: init.method, url });
    if (init.method === 'GET') {
      const gone = (id: string) => calls.some((call) => call.method === 'DELETE' && call.url.endsWith(id));

      return { status: 200, json: async () => ({ data: instances.filter((one) => !gone(one.id)) }) };
    }

    return { status: 204, json: async () => null };
  };

  return { calls, fetchFn };
}

const deleted = (calls: Call[]) => calls.filter((call) => call.method === 'DELETE').map((call) => call.url.split('/').pop());

describe('agent37 trial client', () => {
  it('refuses a guarded call once the time limit passed', async () => {
    const { fetchFn } = fakeApi([]);
    const client = trialClient({ key: 'k', fetchFn, nowMs: () => LIMIT_MS + 1, startedAtMs: 0, limitMs: LIMIT_MS, prefix: PREFIX });

    await expect(client.api('GET', '/billing')).rejects.toThrow('run limit');
  });

  it('cleanup still deletes every machine after the time limit passed', async () => {
    const { calls, fetchFn } = fakeApi([{ id: 'aaaaaaaaaa', name: `${PREFIX}a` }, { id: 'bbbbbbbbbb', name: `${PREFIX}b` }]);
    const client = trialClient({ key: 'k', fetchFn, nowMs: () => LIMIT_MS * 10, startedAtMs: 0, limitMs: LIMIT_MS, prefix: PREFIX });
    client.track('aaaaaaaaaa');

    const left = await client.cleanup();

    expect(left).toEqual([]);
    expect(deleted(calls)).toEqual(expect.arrayContaining(['aaaaaaaaaa', 'bbbbbbbbbb']));
  });

  it('cleanup deletes the machine a timed out create left behind, and only ours', async () => {
    const { calls, fetchFn } = fakeApi([{ id: 'cccccccccc', name: `${PREFIX}c` }, { id: 'dddddddddd', name: 'someone-else' }]);
    const client = trialClient({ key: 'k', fetchFn, nowMs: () => 0, startedAtMs: 0, limitMs: LIMIT_MS, prefix: PREFIX });

    await client.cleanup();

    expect(deleted(calls)).toEqual(['cccccccccc']);
  });

  it('one failed delete does not stop the others', async () => {
    const calls: Call[] = [];
    const fetchFn = async (url: string, init: { method: string }) => {
      calls.push({ method: init.method, url });
      if (init.method === 'DELETE' && url.endsWith('aaaaaaaaaa')) {
        throw new Error('network down');
      }

      return { status: 200, json: async () => ({ data: [] }) };
    };
    const client = trialClient({ key: 'k', fetchFn, nowMs: () => 0, startedAtMs: 0, limitMs: LIMIT_MS, prefix: PREFIX });
    client.track('aaaaaaaaaa');
    client.track('bbbbbbbbbb');

    await client.cleanup();

    expect(deleted(calls)).toContain('bbbbbbbbbb');
  });

  it('an exempt call goes through after the limit', async () => {
    const { fetchFn } = fakeApi([]);
    const client = trialClient({ key: 'k', fetchFn, nowMs: () => LIMIT_MS * 2, startedAtMs: 0, limitMs: LIMIT_MS, prefix: PREFIX });

    await expect(client.api('GET', '/billing', undefined, {}, Limit.Exempt)).resolves.toMatchObject({ status: 200 });
  });
});
