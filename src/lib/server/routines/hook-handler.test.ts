import { describe, expect, it } from 'vitest';
import { Queued, handleHook, type HookStore, type NewEvent } from './hook-handler';
import { secretFor, signFeega } from './hook-signature';

const KEY = 'k'.repeat(32);
const HOOK = 'hk_AAAAAAAAAAAAAAAAAAAAAA';
const NOW = 1_800_000_000_000;
const SECONDS = String(NOW / 1000);

function store(known = true) {
  const queued: NewEvent[] = [];
  const seen = new Set<string>();
  const port: HookStore = {
    hookOf: async (id) => (known && id === HOOK ? { hookId: HOOK, hostId: 'abcdefghij', orgId: 'org-1', routineId: 'weekly' } : null),
    queue: async (event) => {
      if (seen.has(event.dedupe)) {
        return Queued.Replayed;
      }
      seen.add(event.dedupe);
      queued.push(event);

      return Queued.Queued;
    }
  };

  return { port, queued };
}

const signed = (body: string, secret = secretFor(KEY, HOOK)) => new Request('https://oh.feega.app/api/v1/routines/hook/x', { method: 'POST', body, headers: { 'x-feega-timestamp': SECONDS, 'x-feega-signature': signFeega(secret, SECONDS, body) } });

const call = (request: Request, port: HookStore, key: string | undefined = KEY, id = HOOK) => handleHook(request, id, { store: port, key, now: () => NOW });

describe('inbound routine webhook', () => {
  it('queues a signed event for the host of the routine', async () => {
    const { port, queued } = store();

    const response = await call(signed('{"plan":"pro"}'), port);

    expect(response.status).toBe(202);
    expect(queued).toMatchObject([{ hookId: HOOK, hostId: 'abcdefghij', orgId: 'org-1', routineId: 'weekly', kind: 'webhook', payload: { plan: 'pro' } }]);
  });

  it('refuses a replay of the same signed request and queues it once', async () => {
    const { port, queued } = store();

    await call(signed('{"a":1}'), port);
    const again = await call(signed('{"a":1}'), port);

    expect(again.status).toBe(409);
    expect(queued).toHaveLength(1);
  });

  it('refuses a wrong signature and an unknown hook with the same answer, queuing nothing', async () => {
    const wrong = store();
    const unknown = store(false);

    const forged = await call(signed('{}', 'whsec_wrong'), wrong.port);
    const missing = await call(signed('{}'), unknown.port);

    expect([forged.status, missing.status]).toEqual([401, 401]);
    expect(await forged.json()).toEqual(await missing.json());
    expect([...wrong.queued, ...unknown.queued]).toEqual([]);
  });

  it('refuses a body that is not json after it proved the signature', async () => {
    const { port } = store();

    expect((await call(signed('not json'), port)).status).toBe(400);
  });

  it('refuses a body over the size limit before reading a signature', async () => {
    const { port } = store();

    expect((await call(signed(`"${'x'.repeat(300_000)}"`), port)).status).toBe(413);
  });

  it('is off until the hook key is configured', async () => {
    const { port } = store();

    expect((await handleHook(signed('{}'), HOOK, { store: port, key: undefined, now: () => NOW })).status).toBe(503);
  });

  it('files a GitHub delivery as a github event with its name', async () => {
    const { port, queued } = store();
    const body = '{"action":"opened"}';
    const { createHmac } = await import('node:crypto');
    const request = new Request('https://oh.feega.app/x', { method: 'POST', body, headers: { 'x-hub-signature-256': `sha256=${createHmac('sha256', secretFor(KEY, HOOK)).update(body).digest('hex')}`, 'x-github-event': 'pull_request', 'x-github-delivery': 'g-1' } });

    expect((await call(request, port)).status).toBe(202);
    expect(queued[0]).toMatchObject({ kind: 'github', event: 'pull_request', action: 'opened', dedupe: 'g-1' });
  });
});
