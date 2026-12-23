import { describe, expect, it } from 'vitest';
import { deltaHandler, type DeltaRouteDeps } from './delta-route';
import { holdTicket, memoryTickets } from './tarball-ticket';

const REPO = 'acme/shop';
const FROM = 'a'.repeat(40);
const TO = 'b'.repeat(40);
const NOW = 1_000;

function setup(options: { token?: string | null; tickets?: boolean } = {}) {
  const store = memoryTickets();
  const calls: { url: string; auth: string | null; accept: string | null }[] = [];
  const trees: Record<string, unknown> = {
    [FROM]: { tree: [{ path: 'a.txt', mode: '100644', type: 'blob', sha: 'a1' }], truncated: false },
    [TO]: { tree: [{ path: 'a.txt', mode: '100644', type: 'blob', sha: 'a2' }], truncated: false }
  };
  const send = (async (url: string, init?: RequestInit) => {
    const headers = (init?.headers ?? {}) as Record<string, string>;
    calls.push({ url, auth: headers.authorization ?? null, accept: headers.accept ?? null });
    const sha = url.split('/').pop()?.split('?')[0] as string;

    return url.includes('/git/trees/') ? Response.json(trees[sha]) : new Response('two');
  }) as unknown as typeof fetch;
  const deps: DeltaRouteDeps = { store, tokenOf: async () => (options.token === undefined ? 'gh-token' : options.token), send, nowMs: () => NOW };
  const ticket = async (sha = TO) => {
    await holdTicket({ store, token: 'ticket-1', orgId: 'org', repo: REPO, sha, expiresAtMs: NOW + 1000 });

    return 'ticket-1';
  };
  const ask = (headers: Record<string, string>, query = `repo=${REPO}&from=${FROM}&to=${TO}`) => deltaHandler(new Request(`https://app.test/delta?${query}`, { headers }), deps);

  return { ask, ticket, calls };
}

describe('the delta route a machine asks for new commits', () => {
  it('answers a machine holding a ticket with the changed files, read with the team token', async () => {
    const { ask, ticket, calls } = setup();

    const answer = await ask({ authorization: `Bearer ${await ticket()}` });

    expect(answer.status).toBe(200);
    expect(await answer.json()).toEqual({ before: { 'a.txt': 'a1' }, files: [{ path: 'a.txt', exec: false, content: Buffer.from('two').toString('base64') }] });
    expect(calls.every((call) => call.auth === 'Bearer gh-token')).toBe(true);
  });

  it('refuses without a ticket, and a ticket made for another commit', async () => {
    const { ask, ticket } = setup();

    expect((await ask({})).status).toBe(401);
    expect((await ask({ authorization: `Bearer ${await ticket(FROM)}` })).status).toBe(403);
  });

  it('refuses a ticket twice', async () => {
    const { ask, ticket } = setup();
    const headers = { authorization: `Bearer ${await ticket()}` };

    await ask(headers);

    expect((await ask(headers)).status).toBe(401);
  });

  it('refuses a repository or commit that is not plain', async () => {
    const { ask, ticket } = setup();
    const headers = { authorization: `Bearer ${await ticket()}` };

    expect((await ask(headers, `repo=../x&from=${FROM}&to=${TO}`)).status).toBe(400);
    expect((await ask(headers, `repo=${REPO}&from=main&to=${TO}`)).status).toBe(400);
  });

  it('says so when the team has no GitHub connection', async () => {
    const { ask, ticket } = setup({ token: null });

    expect((await ask({ authorization: `Bearer ${await ticket()}` })).status).toBe(502);
  });
});
