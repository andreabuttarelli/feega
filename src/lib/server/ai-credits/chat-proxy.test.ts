import { describe, expect, it, vi } from 'vitest';
import { Reserve, type Hold, type Ledger } from './ledger';
import { forwardChat, type ProxyDeps } from './messages-proxy';
import type { ModelPrice } from './model-prices';
import { UpstreamKind } from './upstream';

const ORG = 'org-1';
const KEY = 'gateway-key-test';
const GPT = 'openai/gpt-6.2-sol';
const PRICE: ModelPrice = { models: [GPT], gateway: GPT, input: 2, write5m: 2, write1h: 2, read: 0.2, output: 10 };
const JSON_TYPE = { 'content-type': 'application/json' };

class FakeLedger implements Ledger {
  holds: Hold[] = [];
  settled = new Map<string, number>();
  released: string[] = [];
  outcome = Reserve.Ok;

  balance = async () => 0;
  closeStale = async () => ({ settled: 0, released: 0, unbilledMillicredits: 0 });
  progress = async () => undefined;
  grantCheckout = async () => true;
  reserve = async (hold: Hold) => {
    if (this.outcome === Reserve.Ok) {
      this.holds.push(hold);
    }

    return this.outcome;
  };
  markForwarded = async () => undefined;
  settle = async (id: string, millicredits: number) => (this.settled.set(id, millicredits), Math.floor(millicredits / 1000));
  release = async (id: string) => void this.released.push(id);
}

const completion = (usage: object = { prompt_tokens: 1000, completion_tokens: 100, prompt_tokens_details: { cached_tokens: 400 } }) => Response.json({ id: 'c1', model: GPT, choices: [], usage }, { headers: JSON_TYPE });

function setup(reply: () => Response = completion, catalogue: ProxyDeps['catalogue'] = async (model) => (model === GPT ? PRICE : undefined)) {
  const ledger = new FakeLedger();
  const send = vi.fn(async () => reply());
  const deps: ProxyDeps = {
    ledger,
    send: send as unknown as typeof fetch,
    upstream: { kind: UpstreamKind.Gateway, url: 'https://gateway.test', key: KEY },
    alert: vi.fn(async () => undefined),
    newId: () => 'req-1',
    buyUrl: 'https://oh.test/billing',
    user: 'user-1',
    wait: async () => undefined,
    full: async () => false,
    catalogue
  };

  return { deps, send, ledger };
}

const chat = (payload: object = {}) =>
  new Request('https://oh.test/api/v1/ai/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer machine' }, body: JSON.stringify({ model: GPT, max_tokens: 200, messages: [{ role: 'user', content: 'hi' }], ...payload }) });

describe('chat completions through the same proxy', () => {
  it('reserves from the catalogue price, forwards to the gateway pinned to the maker, and settles from the usage', async () => {
    const { deps, send, ledger } = setup();

    const response = await forwardChat(chat({ stream: true }), ORG, deps);
    await response.text();

    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    const sent = JSON.parse(String(init.body));
    expect(url).toBe('https://gateway.test/v1/chat/completions');
    expect((init.headers as Headers).get('authorization')).toBe(`Bearer ${KEY}`);
    expect(sent.providerOptions).toEqual({ gateway: { only: ['openai'], zeroDataRetention: true, disallowPromptTraining: true } });
    expect(sent.stream_options).toEqual({ include_usage: true });
    expect(ledger.holds).toHaveLength(1);
    expect(ledger.holds[0].credits).toBeGreaterThan(0);
  });

  it('settles the credits of a plain answer, cached input at the cache price plus our 15 percent', async () => {
    const { deps, ledger } = setup();

    await (await forwardChat(chat(), ORG, deps)).text();

    const microUsd = 600 * 2 + 100 * 10 + 400 * 0.2;
    expect(ledger.settled.get('req-1')).toBe(Math.ceil(microUsd * 0.1 * 1.15 - 1e-9));
  });

  it('does not sell a model the catalogue has no price for', async () => {
    const { deps, send } = setup(completion, async () => undefined);

    const response = await forwardChat(chat(), ORG, deps);

    expect(response.status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });

  it('answers 402 with the way to buy when the credits are short', async () => {
    const { deps, send, ledger } = setup();
    ledger.outcome = Reserve.Insufficient;

    const response = await forwardChat(chat(), ORG, deps);

    expect(response.status).toBe(402);
    expect(await response.json()).toMatchObject({ error: { type: 'insufficient_credits', buy_url: 'https://oh.test/billing' } });
    expect(send).not.toHaveBeenCalled();
  });

  it('turns a gateway 402 into Feega is full, mails the owner, and releases the hold', async () => {
    const { deps, ledger } = setup(() => new Response('{}', { status: 402 }));

    const response = await forwardChat(chat(), ORG, deps);

    expect(response.status).toBe(503);
    expect(deps.alert).toHaveBeenCalled();
    expect(ledger.released).toEqual(['req-1']);
  });

  it('never leaks the gateway key into the answer', async () => {
    const { deps } = setup();

    const text = await (await forwardChat(chat(), ORG, deps)).text();

    expect(text).not.toContain(KEY);
  });
});
