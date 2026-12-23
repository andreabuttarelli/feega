import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { accountToken } from '../../../../inspect/src/host/account';
import { creditsRelay } from '../../../../inspect/src/host/ai/credits-relay';
import { machineAccountStore } from '../../../../inspect/src/host/machine-credential';
import { Reserve, type Hold, type Ledger } from '../ai-credits/ledger';
import { forwardMessages, type ProxyDeps } from '../ai-credits/messages-proxy';
import { UpstreamKind } from '../ai-credits/upstream';
import { Caller, machineCallerOf } from './machine-auth';
import { mintCredential } from './machine-credential';

const SECRET = 'relay-signing-secret';
const GATEWAY = 'https://oh.test/api/v1/ai';
const BUY_URL = 'https://oh.test/app/settings/billing#top-up';
const NOW = 1_800_000_000_000;
const SONNET = 'claude-sonnet-5-6';
const claims = { sbx: 'sbx-1', org: 'org-1', sub: 'user-1' };
const dirs: string[] = [];

afterEach(() => dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

class Books implements Ledger {
  holds: Hold[] = [];
  settled: number[] = [];
  released = 0;
  outcome = Reserve.Ok;
  balance = async () => 0;
  closeStale = async () => ({ settled: 0, released: 0, unbilledMillicredits: 0 });
  progress = async () => undefined;
  grantCheckout = async () => true;
  reserve = async (hold: Hold) => (this.outcome === Reserve.Ok && this.holds.push(hold), this.outcome);
  markForwarded = async () => undefined;
  settle = async (_id: string, millicredits: number) => (this.settled.push(millicredits), millicredits);
  release = async () => void this.released++;
}

async function machine() {
  const home = mkdtempSync(join(tmpdir(), 'feega-machine-'));
  dirs.push(home);
  const file = join(home, 'credential');
  const token = await mintCredential(claims, SECRET, NOW);
  writeFileSync(file, JSON.stringify({ token, expires_at: Math.floor(NOW / 1000) + 1200 }), { mode: 0o600 });

  const books = new Books();
  const upstream: Request[] = [];
  const model = async (input: RequestInfo | URL, init?: RequestInit) => {
    upstream.push(new Request(input, init));

    return new Response(JSON.stringify({ id: 'msg_1', model: SONNET, content: [{ type: 'text', text: 'done' }], usage: { input_tokens: 1000, output_tokens: 500 } }), { headers: { 'content-type': 'application/json' } });
  };
  const deps: ProxyDeps = { ledger: books, send: model as typeof fetch, upstream: { kind: UpstreamKind.Gateway, url: 'https://model.test', key: 'oidc-now' }, alert: async () => undefined, newId: () => `req-${books.holds.length}`, buyUrl: BUY_URL, user: 'user-1', wait: async () => undefined, full: async () => false, catalogue: async () => undefined };

  const controlPlane = (async (url: string, init: RequestInit) => {
    const request = new Request(url, init);
    const caller = await machineCallerOf(request, { secret: SECRET, nowMs: () => NOW, live: async () => ({ orgId: 'org-1' }) });

    return caller.kind === Caller.Machine ? forwardMessages(request, caller.orgId, deps) : new Response('{}', { status: 401 });
  }) as unknown as typeof fetch;

  const store = machineAccountStore({ FEEGA_MACHINE_CREDENTIAL: file }, () => NOW);
  const relay = creditsRelay({ gateway: async () => ((await accountToken(store, Math.floor(NOW / 1000))) ? { url: GATEWAY, token: (await accountToken(store, Math.floor(NOW / 1000)))! } : null), send: controlPlane });

  return { relay, books, upstream, token };
}

const turn = (relay: Awaited<ReturnType<typeof machine>>['relay']) =>
  relay.lease('chat-1').then(({ url, secret }) => fetch(`${url}/v1/messages`, { method: 'POST', headers: { authorization: `Bearer ${secret}`, 'content-type': 'application/json' }, body: JSON.stringify({ model: SONNET, max_tokens: 1024, messages: [{ role: 'user', content: 'edit the file' }] }) }));

describe('a chat turn on a Cloud machine, with no login', () => {
  it('reserves the team credits, reaches the model with our key and settles', async () => {
    const { relay, books, upstream, token } = await machine();

    const reply = await turn(relay);

    expect(reply.status).toBe(200);
    expect(books.holds).toHaveLength(1);
    expect(books.holds[0]).toMatchObject({ orgId: 'org-1' });
    expect(books.settled).toHaveLength(1);
    expect(upstream[0].headers.get('authorization')).toBe('Bearer oidc-now');
    expect(upstream[0].headers.get('x-api-key')).toBeNull();
    expect(JSON.stringify([...upstream[0].headers])).not.toContain(token);
    relay.close();
  });

  it('answers Not enough credits with the way to buy when the team is empty', async () => {
    const { relay, books } = await machine();
    books.outcome = Reserve.Insufficient;

    const reply = await turn(relay);

    expect(reply.status).toBe(402);
    expect(JSON.stringify(await reply.json())).toContain(BUY_URL);
    expect(books.settled).toHaveLength(0);
    relay.close();
  });
});
