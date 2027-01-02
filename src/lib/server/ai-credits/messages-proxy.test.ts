import { describe, expect, it, vi } from 'vitest';
import { LIMITS, MAX_OUTPUT_TOKENS } from './abuse-policy';
import { Reserve, type Hold, type Ledger } from './ledger';
import { forwardCountTokens, forwardMessages, type ProxyDeps } from './messages-proxy';
import { millicreditsFor } from './model-prices';
import { UpstreamKind } from './upstream';

const ORG = 'org-1';
const USER = 'user-1';
const UPSTREAM_KEY = 'sk-upstream-test';
const SONNET = 'claude-sonnet-5-6';
const MILLICREDITS_PER_CREDIT = 1000;
const SSE = { 'content-type': 'text/event-stream' };
const JSON_TYPE = { 'content-type': 'application/json' };
const enc = new TextEncoder();

const upstreamReply = (usage: object = { input_tokens: 1000, output_tokens: 500 }) => new Response(JSON.stringify({ id: 'msg_1', model: SONNET, content: [], usage }), { headers: JSON_TYPE });

const sse = (data: object) => `data: ${JSON.stringify(data)}\n\n`;

class FakeLedger implements Ledger {
  calls: string[] = [];
  holds: Hold[] = [];
  open = new Set<string>();
  settled = new Map<string, number>();
  settleFailures = 0;
  outcome = Reserve.Ok;

  balance = async () => 0;
  closeStale = async () => ({ settled: 0, released: 0, unbilledMillicredits: 0 });
  progressed = new Map<string, number>();
  progress = async (id: string, millicredits: number) => void this.progressed.set(id, millicredits);
  grantCheckout = async () => true;

  reserve = async (hold: Hold) => {
    this.calls.push('reserve');
    if (this.outcome === Reserve.Ok) {
      this.holds.push(hold);
      this.open.add(hold.requestId);
    }

    return this.outcome;
  };

  markForwarded = async () => void this.calls.push('forwarded');

  settle = async (id: string, millicredits: number) => {
    this.calls.push('settle');
    if (this.settleFailures > 0) {
      this.settleFailures--;
      throw new Error('database down');
    }
    if (this.open.delete(id)) {
      this.settled.set(id, millicredits);
    }

    return Math.floor(millicredits / MILLICREDITS_PER_CREDIT);
  };

  release = async (id: string) => {
    this.calls.push('release');
    this.open.delete(id);
  };
}

function setup(reply: () => Response | Promise<Response> = upstreamReply) {
  const ledger = new FakeLedger();
  const send = vi.fn(async () => {
    ledger.calls.push('send');

    return reply();
  });
  const deps: ProxyDeps = {
    ledger,
    send: send as unknown as typeof fetch,
    upstream: { kind: UpstreamKind.Anthropic, url: 'https://upstream.test', key: UPSTREAM_KEY },
    alert: async () => undefined,
    newId: (() => {
      let n = 0;
      return () => `req-${++n}`;
    })(),
    buyUrl: 'https://oh.test/app/settings/billing',
    user: USER,
    wait: async () => undefined,
    full: async () => false,
    catalogue: async () => undefined
  };

  return { deps, send, ledger };
}

const body = (extra: object = {}) => ({ model: SONNET, max_tokens: 64, messages: [{ role: 'user', content: 'hi' }], ...extra });

const messages = (payload: unknown = body(), headers: Record<string, string> = {}, signal?: AbortSignal) =>
  new Request('https://oh.test/api/v1/ai/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer user-jwt', ...headers }, body: JSON.stringify(payload), signal });

const drained = async (response: Response) => (await response.text(), response);

describe('refusing before anything is spent', () => {
  it('answers 402 with the way to buy when the credits are short, and never calls the upstream', async () => {
    const { deps, send, ledger } = setup();
    ledger.outcome = Reserve.Insufficient;

    const response = await forwardMessages(messages(), ORG, deps);

    expect(response.status).toBe(402);
    expect(await response.json()).toMatchObject({ type: 'error', error: { type: 'insufficient_credits', buy_url: 'https://oh.test/app/settings/billing' } });
    expect(send).not.toHaveBeenCalled();
  });

  it('answers 503 Cloud is full and reserves nothing when the global cap is reached', async () => {
    const { deps, send, ledger } = setup();
    deps.full = async () => true;
    ledger.outcome = Reserve.Ok;

    const response = await forwardMessages(messages(), ORG, deps);

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ type: 'error', error: { message: 'Cloud is full for today.' } });
    expect(send).not.toHaveBeenCalled();
    expect(ledger.calls).not.toContain('reserve');
  });

  it('answers 402 that trial credits do not pay for AI, and never calls the upstream', async () => {
    const { deps, send, ledger } = setup();
    ledger.outcome = Reserve.TrialOnly;

    const response = await forwardMessages(messages(), ORG, deps);

    expect(response.status).toBe(402);
    expect(await response.json()).toMatchObject({ type: 'error', error: { type: 'trial_credits_machine_only', buy_url: 'https://oh.test/app/settings/billing' } });
    expect(send).not.toHaveBeenCalled();
  });

  it.each([
    [Reserve.OrgMinute, '60'],
    [Reserve.UserMinute, '60'],
    [Reserve.OrgDay, '3600'],
    [Reserve.UserDay, '3600']
  ])('answers 429 with a retry time when the %s limit is hit', async (outcome, retryAfter) => {
    const { deps, send, ledger } = setup();
    ledger.outcome = outcome;

    const response = await forwardMessages(messages(), ORG, deps);

    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBe(retryAfter);
    expect(await response.json()).toMatchObject({ error: { type: 'rate_limit_error' } });
    expect(send).not.toHaveBeenCalled();
  });

  it('refuses a model it does not sell', async () => {
    const { deps, send, ledger } = setup();

    const response = await forwardMessages(messages(body({ model: 'gpt-5' })), ORG, deps);

    expect(response.status).toBe(400);
    expect(send).not.toHaveBeenCalled();
    expect(ledger.calls).toEqual([]);
  });

  it('refuses a max_tokens above the cap, or none at all', async () => {
    const { deps, send } = setup();

    const tooMany = await forwardMessages(messages(body({ max_tokens: MAX_OUTPUT_TOKENS + 1 })), ORG, deps);
    const missing = await forwardMessages(messages({ model: SONNET, messages: [] }), ORG, deps);

    expect([tooMany.status, missing.status]).toEqual([400, 400]);
    expect(send).not.toHaveBeenCalled();
  });

  it('accepts max_tokens exactly at the cap', async () => {
    const { deps } = setup();

    expect((await drained(await forwardMessages(messages(body({ max_tokens: MAX_OUTPUT_TOKENS })), ORG, deps))).status).toBe(200);
  });

  it('answers 503 when the upstream key is not set', async () => {
    const { deps, send } = setup();

    const response = await forwardMessages(messages(), ORG, { ...deps, upstream: { ...deps.upstream, key: '' } });

    expect(response.status).toBe(503);
    expect(send).not.toHaveBeenCalled();
  });

  it('rejects a body that is not JSON', async () => {
    const { deps } = setup();
    const bad = new Request('https://oh.test/api/v1/ai/v1/messages', { method: 'POST', body: 'nope' });

    expect((await forwardMessages(bad, ORG, deps)).status).toBe(400);
  });
});

describe('reserve before, settle after', () => {
  it('reserves, then forwards, then settles', async () => {
    const { deps, ledger } = setup();

    await drained(await forwardMessages(messages(), ORG, deps));

    expect(ledger.calls).toEqual(['reserve', 'forwarded', 'send', 'settle']);
  });

  it('reserves at least what the longest answer it allows could cost', async () => {
    const { deps, ledger } = setup();

    await drained(await forwardMessages(messages(body({ max_tokens: 10_000 })), ORG, deps));

    const worst = millicreditsFor(SONNET, { input: 0, output: 10_000, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0 })! / MILLICREDITS_PER_CREDIT;
    expect(ledger.holds[0].credits).toBeGreaterThanOrEqual(worst);
    expect(ledger.holds[0]).toMatchObject({ orgId: ORG, userId: USER, model: SONNET, limits: LIMITS });
  });

  it('forwards with the Feega key and never the user token', async () => {
    const { deps, send } = setup();

    await drained(await forwardMessages(messages(undefined, { 'anthropic-beta': 'prompt-caching-2024-07-31' }), ORG, deps));

    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    const headers = new Headers(init.headers);
    expect(url).toBe('https://upstream.test/v1/messages');
    expect(headers.get('x-api-key')).toBe(UPSTREAM_KEY);
    expect(headers.get('authorization')).toBeNull();
    expect(headers.get('anthropic-beta')).toBe('prompt-caching-2024-07-31');
    expect(headers.get('anthropic-version')).toBeTruthy();
  });

  it('settles the cost of the tokens the upstream reported, each cache column at its own price', async () => {
    const usage = { input_tokens: 1000, output_tokens: 500, cache_read_input_tokens: 2000, cache_creation_input_tokens: 300, cache_creation: { ephemeral_5m_input_tokens: 100, ephemeral_1h_input_tokens: 200 } };
    const { deps, ledger } = setup(() => upstreamReply(usage));

    await drained(await forwardMessages(messages(), ORG, deps));

    const expected = millicreditsFor(SONNET, { input: 1000, output: 500, cacheRead: 2000, cacheWrite5m: 100, cacheWrite1h: 200 });
    expect([...ledger.settled.values()]).toEqual([expected]);
  });

  it('settles from the reported tokens, not from the length of text and pictures', async () => {
    const usage = { input_tokens: 1000, output_tokens: 500 };
    const { deps, ledger } = setup(() => upstreamReply(usage));
    const pictured = {
      ...body(),
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: 'x'.repeat(50_000) },
            { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'A'.repeat(500_000) } }
          ]
        }
      ]
    };

    await drained(await forwardMessages(messages(pictured), ORG, deps));

    const expected = millicreditsFor(SONNET, { input: 1000, output: 500, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0 });
    expect([...ledger.settled.values()]).toEqual([expected]);
    expect(ledger.holds[0].credits).toBeLessThan(20);
  });

  it('counts a data field that is not a server picture block as text', async () => {
    const { deps, ledger } = setup();
    const payload = body({ messages: [{ role: 'user', content: [{ type: 'text', text: 'hi', data: 'A'.repeat(49_900) }] }] });
    const expected = millicreditsFor(SONNET, { input: 19_000, output: 64, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0 })! / MILLICREDITS_PER_CREDIT;

    await drained(await forwardMessages(messages(payload), ORG, deps));

    expect(ledger.holds[0].credits).toBeGreaterThanOrEqual(expected);
  });

  it('makes a request id of its own, so a client key cannot make a request free', async () => {
    const { deps, ledger } = setup();

    await drained(await forwardMessages(messages(undefined, { 'idempotency-key': 'free-1', 'x-request-id': 'free-2' }), ORG, deps));
    await drained(await forwardMessages(messages(undefined, { 'idempotency-key': 'free-1', 'x-request-id': 'free-2' }), ORG, deps));

    expect(ledger.holds.map((hold) => hold.requestId)).toEqual(['req-1', 'req-2']);
    expect(ledger.settled.size).toBe(2);
  });

  it('releases the hold and charges nothing when the upstream fails', async () => {
    const { deps, ledger } = setup(() => new Response('{"type":"error"}', { status: 529, headers: JSON_TYPE }));

    const response = await drained(await forwardMessages(messages(), ORG, deps));

    expect(response.status).toBe(529);
    expect(ledger.calls).toEqual(['reserve', 'forwarded', 'send', 'release']);
    expect(ledger.settled.size).toBe(0);
  });

  it('releases the hold and answers 502 when the upstream cannot be reached', async () => {
    const { deps, ledger } = setup(() => {
      throw new Error('connect ECONNREFUSED');
    });

    const response = await forwardMessages(messages(), ORG, deps);

    expect(response.status).toBe(502);
    expect(ledger.open.size).toBe(0);
    expect(ledger.settled.size).toBe(0);
  });

  it('passes the signal of the request to the upstream, so a reader who leaves stops the model', async () => {
    const { deps, send } = setup();
    const stop = new AbortController();
    const request = messages(body(), {}, stop.signal);

    await drained(await forwardMessages(request, ORG, deps));

    const [, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.signal).toBe(request.signal);
  });

  it('releases the hold when the reader leaves before the model answers', async () => {
    const { deps, ledger } = setup();
    const stop = new AbortController();
    const started = new Promise<void>((resolve) => {
      deps.send = vi.fn((_url: string, init: RequestInit) => {
        ledger.calls.push('send');

        return new Promise<Response>((_done, fail) => {
          init.signal?.addEventListener('abort', () => fail(new Error('aborted')), { once: true });
          resolve();
        });
      }) as unknown as typeof fetch;
    });

    const pending = forwardMessages(messages(body(), {}, stop.signal), ORG, deps);
    await started;
    stop.abort();
    const response = await pending;

    expect(response.status).toBe(502);
    expect(ledger.open.size).toBe(0);
    expect(ledger.calls).toContain('release');
  });
});

describe('a settle that fails after the model answered', () => {
  it('is tried again and charged once', async () => {
    const { deps, ledger } = setup();
    ledger.settleFailures = 2;

    await drained(await forwardMessages(messages(), ORG, deps));

    expect(ledger.calls.filter((call) => call === 'settle')).toHaveLength(3);
    expect(ledger.settled.size).toBe(1);
  });

  it('leaves the hold open for the hourly reconcile when it keeps failing, and says so', async () => {
    const { deps, ledger } = setup();
    ledger.settleFailures = 99;
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await drained(await forwardMessages(messages(), ORG, deps));

    expect(response.status).toBe(200);
    expect(ledger.open.size).toBe(1);
    expect(ledger.calls).not.toContain('release');
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});

describe('a stream the client cut', () => {
  const cutStream = () => {
    const start = sse({ type: 'message_start', message: { model: SONNET, usage: { input_tokens: 1000, output_tokens: 1 } } });
    const text = sse({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'y'.repeat(900) } });

    return new Response(
      new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(enc.encode(start + text));
        }
      }),
      { headers: SSE }
    );
  };

  it('is charged the input and the output that had been streamed, and nothing is left open', async () => {
    const { deps, ledger } = setup(cutStream);

    const response = await forwardMessages(messages(body({ stream: true })), ORG, deps);
    const reader = response.body!.getReader();
    await reader.read();
    await reader.cancel();

    expect([...ledger.settled.values()]).toEqual([millicreditsFor(SONNET, { input: 1000, output: 300, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0 })]);
    expect(ledger.open.size).toBe(0);
  });

  it('records what has streamed while the reply is still going, so a lost settle can be charged fairly', async () => {
    const { deps, ledger } = setup(cutStream);

    const response = await forwardMessages(messages(body({ stream: true })), ORG, deps);
    await response.body!.getReader().read();

    expect([...ledger.progressed.values()]).toEqual([millicreditsFor(SONNET, { input: 1000, output: 300, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0 })]);
    expect(ledger.settled.size).toBe(0);
  });

  it('is released when it was cut before the model said anything', async () => {
    const { deps, ledger } = setup(
      () =>
        new Response(
          new ReadableStream<Uint8Array>({
            start() {
              return undefined;
            }
          }),
          { headers: SSE }
        )
    );

    const response = await forwardMessages(messages(body({ stream: true })), ORG, deps);
    await response.body!.getReader().cancel();

    expect(ledger.calls).toContain('release');
    expect(ledger.settled.size).toBe(0);
  });
});

describe('count_tokens', () => {
  const count = (payload: unknown = { model: SONNET, messages: [{ role: 'user', content: 'hi' }] }) =>
    new Request('https://oh.test/api/v1/ai/v1/messages/count_tokens', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer user-jwt' }, body: JSON.stringify(payload) });

  it('is passed on with the Feega key and costs nothing', async () => {
    const { deps, send, ledger } = setup(() => Response.json({ input_tokens: 42 }));

    const response = await forwardCountTokens(count(), deps);

    expect(await response.json()).toEqual({ input_tokens: 42 });
    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://upstream.test/v1/messages/count_tokens');
    expect(new Headers(init.headers).get('x-api-key')).toBe(UPSTREAM_KEY);
    expect(new Headers(init.headers).get('authorization')).toBeNull();
    expect(ledger.calls).toEqual(['send']);
  });

  it('refuses a model it does not sell', async () => {
    const { deps, send } = setup();

    expect((await forwardCountTokens(count({ model: 'gpt-5', messages: [] }), deps)).status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });

  it('answers 503 when the upstream key is not set', async () => {
    const { deps } = setup();

    expect((await forwardCountTokens(count(), { ...deps, upstream: { ...deps.upstream, key: '' } })).status).toBe(503);
  });
});

describe('through the Vercel AI Gateway', () => {
  const gateway = (reply?: () => Response | Promise<Response>) => {
    const world = setup(reply);
    const alerts: string[] = [];
    world.deps.upstream = { kind: UpstreamKind.Gateway, url: 'https://gateway.test', key: 'oidc-now' };
    world.deps.alert = async (why) => void alerts.push(why);

    return { ...world, alerts };
  };

  it('sends the Bearer token, the gateway model id and the pinned provider options', async () => {
    const { deps, send } = gateway();

    await drained(await forwardMessages(messages(body(), { 'anthropic-beta': 'claude-code-20250219' }), ORG, deps));

    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    const headers = new Headers(init.headers);
    const sent = JSON.parse(String(init.body));
    expect(url).toBe('https://gateway.test/v1/messages');
    expect(headers.get('authorization')).toBe('Bearer oidc-now');
    expect(headers.get('x-api-key')).toBeNull();
    expect(headers.get('anthropic-beta')).toBe('claude-code-20250219');
    expect(sent.model).toBe('anthropic/claude-sonnet-5.6');
    expect(sent.providerOptions.gateway.only).toEqual(['anthropic']);
  });

  it('never charges below the cost the gateway reports, markup included', async () => {
    const reply = () => new Response(JSON.stringify({ model: SONNET, usage: { input_tokens: 1, output_tokens: 1 }, provider_metadata: { gateway: { gatewayCost: '0.01' } } }), { headers: JSON_TYPE });
    const { deps, ledger } = gateway(reply);

    await drained(await forwardMessages(messages(), ORG, deps));

    expect([...ledger.settled.values()]).toEqual([1150]);
  });

  it('prices by the model the person asked for when the gateway answers with its own id', async () => {
    const { deps, ledger } = gateway(() => upstreamReply({ input_tokens: 1000, output_tokens: 500, cache_read_input_tokens: 2000, cache_creation_input_tokens: 400 }));

    await drained(await forwardMessages(messages(), ORG, deps));

    const usage = { input: 1000, output: 500, cacheRead: 2000, cacheWrite5m: 400, cacheWrite1h: 0 };
    expect([...ledger.settled.values()]).toEqual([millicreditsFor(SONNET, usage)]);
  });

  it.each([402, 429])('answers a gateway %i as Feega AI full for today, releases the hold and tells the owner', async (status) => {
    const { deps, ledger, alerts } = gateway(() => new Response('{"error":"credits"}', { status }));

    const response = await forwardMessages(messages(), ORG, deps);

    expect(response.status).toBe(503);
    expect(JSON.stringify(await response.json())).toContain("Feega's AI is full for today");
    expect(ledger.calls).toContain('release');
    expect(ledger.settled.size).toBe(0);
    expect(alerts).toHaveLength(1);
  });

  it('answers a gateway 403 about the free tier as Feega AI full, never with its text', async () => {
    const { deps, ledger, alerts } = gateway(() => new Response('{"error":{"message":"Free tier users do not have access to this model"}}', { status: 403 }));

    const response = await forwardMessages(messages(), ORG, deps);
    const text = JSON.stringify(await response.json());

    expect(response.status).toBe(503);
    expect(text).toContain("Feega's AI is full for today");
    expect(text).not.toContain('Free tier');
    expect(ledger.calls).toContain('release');
    expect(alerts).toHaveLength(1);
  });

  it('passes another gateway 403 on and does not alert', async () => {
    const { deps, alerts } = gateway(() => new Response('{"error":"forbidden"}', { status: 403 }));

    expect((await forwardMessages(messages(), ORG, deps)).status).toBe(403);
    expect(alerts).toHaveLength(0);
  });

  it('passes other gateway errors on and does not alert', async () => {
    const { deps, alerts } = gateway(() => new Response('{"error":"bad"}', { status: 400 }));

    expect((await forwardMessages(messages(), ORG, deps)).status).toBe(400);
    expect(alerts).toHaveLength(0);
  });

  it('counts tokens with the gateway model id', async () => {
    const { deps, send } = gateway(() => new Response('{"input_tokens":5}'));

    await forwardCountTokens(new Request('https://oh.test/x', { method: 'POST', body: JSON.stringify({ model: SONNET, messages: [] }) }), deps);

    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://gateway.test/v1/messages/count_tokens');
    expect(JSON.parse(String(init.body)).model).toBe('anthropic/claude-sonnet-5.6');
  });

  it('refuses before reserving when no token reached it', async () => {
    const { deps, ledger } = gateway();
    deps.upstream = { ...deps.upstream, key: '' };

    expect((await forwardMessages(messages(), ORG, deps)).status).toBe(503);
    expect(ledger.calls).not.toContain('reserve');
  });
});

describe('hold attribution on messages', () => {
  it('tags the reserved hold with the project without failing if tagging rejects', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { deps } = setup();
    const tagHold = vi.fn(async () => {
      throw new Error('write failed');
    });
    deps.projectId = 'proj-1';
    deps.tagHold = tagHold;

    const response = await drained(await forwardMessages(messages(), ORG, deps));

    expect(response.status).toBe(200);
    expect(tagHold).toHaveBeenCalledWith('req-1', { projectId: 'proj-1' });
    logged.mockRestore();
  });
});
