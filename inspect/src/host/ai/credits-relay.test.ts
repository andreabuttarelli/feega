import { spawn, spawnSync } from 'node:child_process';
import { createServer, request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { creditsRelay, type GatewayAccess, type Relay } from './credits-relay';

const GATEWAY = 'https://oh.test/api/v1/ai';
const BODY = JSON.stringify({ model: 'claude-sonnet-5-6', max_tokens: 8, messages: [] });

type Sent = { url: string; headers: Headers; body: string; signal?: AbortSignal | null };

let relay: Relay | null = null;

afterEach(() => {
  relay?.close();
  relay = null;
});

function setup(tokens: (string | null)[] = ['jwt-1'], reply: () => Response = () => Response.json({ ok: true })) {
  const sent: Sent[] = [];
  const asked = vi.fn();
  let n = 0;
  const gateway = async (): Promise<GatewayAccess | null> => {
    asked();
    const token = tokens[Math.min(n++, tokens.length - 1)];

    return token ? { url: GATEWAY, token } : null;
  };
  const send = (async (url: string, init: RequestInit) => {
    sent.push({ url, headers: new Headers(init.headers), body: String(init.body ?? ''), signal: init.signal });

    return reply();
  }) as unknown as typeof fetch;
  relay = creditsRelay({ gateway, send });

  return { relay, sent, asked };
}

const post = (lease: { url: string; secret: string }, path = '/v1/messages', init: RequestInit = {}) =>
  fetch(`${lease.url}${path}`, { method: 'POST', headers: { authorization: `Bearer ${lease.secret}`, 'content-type': 'application/json', 'anthropic-version': '2023-06-01' }, body: BODY, ...init });

describe('the credits relay', () => {
  it('listens on this computer only', async () => {
    const { relay } = setup();

    const lease = await relay.lease('chat-1');

    expect(new URL(lease.url).hostname).toBe('127.0.0.1');
  });

  it('forwards to the Feega gateway with the account token, never the secret the agent holds', async () => {
    const { relay, sent } = setup(['jwt-1']);
    const lease = await relay.lease('chat-1');

    const reply = await post(lease);

    expect(await reply.json()).toEqual({ ok: true });
    expect(sent[0].url).toBe(`${GATEWAY}/v1/messages`);
    expect(sent[0].body).toBe(BODY);
    expect(sent[0].headers.get('authorization')).toBe('Bearer jwt-1');
    expect(sent[0].headers.get('authorization')).not.toContain(lease.secret);
    expect(sent[0].headers.get('x-api-key')).toBeNull();
    expect(sent[0].headers.get('anthropic-version')).toBe('2023-06-01');
  });

  it('attaches a fresh token to every request, so a chat open for hours keeps working', async () => {
    const { relay, sent } = setup(['jwt-hour-0', 'jwt-hour-1', 'jwt-hour-2']);
    const lease = await relay.lease('chat-1');

    await post(lease);
    await post(lease);
    await post(lease);

    expect(sent.map((call) => call.headers.get('authorization'))).toEqual(['Bearer jwt-hour-0', 'Bearer jwt-hour-1', 'Bearer jwt-hour-2']);
  });

  it('marks every request of a run itself, and takes no mark from the agent', async () => {
    const { relay, sent } = setup();
    relay.mark('wake', 'r1');
    const run = await relay.lease('wake');
    const chat = await relay.lease('chat-1');
    const forged = (lease: { secret: string }) => ({ headers: { authorization: `Bearer ${lease.secret}`, 'x-feega-run': 'forged' } });

    await post(run);
    await post(run, '/v1/messages', forged(run));
    await post(chat, '/v1/messages', forged(chat));

    expect(sent.map((call) => call.headers.get('x-feega-run'))).toEqual(['r1', 'r1', null]);
  });

  it('refuses a program that does not hold the secret, without asking for the account token', async () => {
    const { relay, sent, asked } = setup();
    const lease = await relay.lease('chat-1');

    const none = await post({ ...lease, secret: '' });
    const wrong = await post({ ...lease, secret: 'guess' });
    const rawHeaders = await fetch(`${lease.url}/v1/messages`, { method: 'POST', body: BODY });

    expect([none.status, wrong.status, rawHeaders.status]).toEqual([401, 401, 401]);
    expect(sent).toEqual([]);
    expect(asked).not.toHaveBeenCalled();
  });

  it('gives each chat its own secret, and stops honouring one when its chat ends', async () => {
    const { relay, sent } = setup();
    const one = await relay.lease('chat-1');
    const two = await relay.lease('chat-2');

    expect(one.secret).not.toBe(two.secret);
    expect(one.url).toBe(two.url);
    expect((await post(one)).status).toBe(200);

    relay.end('chat-1');

    expect((await post(one)).status).toBe(401);
    expect((await post(two)).status).toBe(200);
    expect(sent).toHaveLength(2);
  });

  it('gives the same chat the same secret when it asks again', async () => {
    const { relay } = setup();

    expect((await relay.lease('chat-1')).secret).toBe((await relay.lease('chat-1')).secret);
  });

  it('refuses a request that claims another host, as a page in a browser would', async () => {
    const { relay, sent } = setup();
    const lease = await relay.lease('chat-1');
    const port = new URL(lease.url).port;

    const reply = await new Promise<number>((resolve) => {
      import('node:http').then(({ request }) => {
        const req = request({ host: '127.0.0.1', port, path: '/v1/messages', method: 'POST', headers: { host: 'evil.example', authorization: `Bearer ${lease.secret}` } }, (res) => resolve(res.statusCode ?? 0));
        req.end(BODY);
      });
    });

    expect(reply).toBe(401);
    expect(sent).toEqual([]);
  });

  it('is only a way to the messages endpoints, not an open proxy', async () => {
    const { relay, sent } = setup();
    const lease = await relay.lease('chat-1');

    expect((await post(lease, '/v1/models')).status).toBe(404);
    expect((await post(lease, '/../../etc/passwd')).status).toBe(404);
    expect((await post(lease, '/v1/messages', { method: 'GET', body: undefined })).status).toBe(405);
    expect(sent).toEqual([]);
  });

  it('passes count_tokens on', async () => {
    const { relay, sent } = setup();
    const lease = await relay.lease('chat-1');

    await post(lease, '/v1/messages/count_tokens');

    expect(sent[0].url).toBe(`${GATEWAY}/v1/messages/count_tokens`);
  });

  it('passes chat completions on, for the agent that speaks that format', async () => {
    const { relay, sent } = setup();
    const lease = await relay.lease('chat-1');

    await post(lease, '/v1/chat/completions');

    expect(sent[0].url).toBe(`${GATEWAY}/v1/chat/completions`);
  });

  it('tells the agent to sign in when the account has no token', async () => {
    const { relay, sent } = setup([null]);
    const lease = await relay.lease('chat-1');

    const reply = await post(lease);

    expect(reply.status).toBe(401);
    expect(JSON.stringify(await reply.json())).toContain('Sign in to Feega');
    expect(sent).toEqual([]);
  });

  it('hands back a refusal such as out of credits as it came', async () => {
    const { relay } = setup(['jwt-1'], () => new Response(JSON.stringify({ type: 'error', error: { type: 'insufficient_credits', buy_url: 'https://oh.test/buy' } }), { status: 402, headers: { 'content-type': 'application/json' } }));
    const lease = await relay.lease('chat-1');

    const reply = await post(lease);

    expect(reply.status).toBe(402);
    expect(await reply.json()).toMatchObject({ error: { type: 'insufficient_credits', buy_url: 'https://oh.test/buy' } });
  });

  it('streams the answer through and cuts the gateway request when the agent hangs up', async () => {
    const enc = new TextEncoder();
    const { relay, sent } = setup(['jwt-1'], () => new Response(
      new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(enc.encode('data: {"type":"message_start"}\n\n'));
        }
      }),
      { headers: { 'content-type': 'text/event-stream' } }
    ));
    const lease = await relay.lease('chat-1');
    const hangUp = new AbortController();

    const reply = await post(lease, '/v1/messages', { signal: hangUp.signal });
    const first = await reply.body!.getReader().read();
    hangUp.abort();

    expect(new TextDecoder().decode(first.value)).toContain('message_start');
    await vi.waitFor(() => expect(sent[0].signal?.aborted).toBe(true));
  });

  it('never writes a token or a secret to the log', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((name) => vi.spyOn(console, name).mockImplementation(() => undefined));
    const { relay } = setup(['jwt-secret-token'], () => {
      throw new Error('upstream boom jwt-secret-token');
    });
    const lease = await relay.lease('chat-1');

    await post(lease);

    const logged = JSON.stringify(spies.flatMap((spy) => spy.mock.calls));
    expect(logged).not.toContain('jwt-secret-token');
    expect(logged).not.toContain(lease.secret);
    spies.forEach((spy) => spy.mockRestore());
  });
});

const hasBun = spawnSync('bun', ['--version']).status === 0;
const IN_BUN = `
const { creditsRelay } = await import(process.env.RELAY);
console.log(JSON.stringify(await creditsRelay({ gateway: async () => ({ url: process.env.GATE, token: 't' }) }).lease('chat')));`;

describe.skipIf(!hasBun)('the credits relay in the desktop app', () => {
  const TOKEN_MS = 50;

  it.each([
    ['while the answer arrives', 0],
    ['before the answer starts', 60_000]
  ])('stops a paid answer when the agent hangs up %s', async (_when, startsAfter) => {
    const paid = { asked: 0, open: 0 };
    const gate = createServer((asked, reply) => {
      asked.resume();
      paid.asked++;
      paid.open++;
      const timers = [setTimeout(() => timers.push(setInterval(() => reply.write('data: token\n\n'), TOKEN_MS)), startsAfter)];
      reply.on('close', () => (paid.open--, timers.forEach(clearInterval)));
    });
    await new Promise<void>((done) => gate.listen(0, '127.0.0.1', done));
    const engine = spawn('bun', ['-e', IN_BUN], { cwd: tmpdir(), env: { ...process.env, RELAY: fileURLToPath(new URL('./credits-relay.ts', import.meta.url)), GATE: `http://127.0.0.1:${(gate.address() as AddressInfo).port}` } });

    try {
      const lease = JSON.parse(String(await new Promise((heard) => engine.stdout.once('data', heard)))) as { url: string; secret: string };
      const agent = request(`${lease.url}/v1/messages`, { method: 'POST', headers: { authorization: `Bearer ${lease.secret}` } });
      agent.on('error', () => undefined);
      const answering = new Promise((heard) => agent.once('response', (reply) => reply.once('data', heard)));
      agent.end(BODY);
      await (startsAfter ? vi.waitFor(() => expect(paid.asked).toBe(1), { timeout: 5000 }) : answering);

      agent.destroy();

      await vi.waitFor(() => expect(paid.open).toBe(0), { timeout: 3000 });
    } finally {
      engine.kill();
      gate.closeAllConnections();
      gate.close();
    }
  }, 15_000);
});
