import { describe, expect, it, vi } from 'vitest';
import { forwardMessages, type ProxyDeps } from './messages-proxy';
import { MODEL_PRICES } from './model-prices';

const ORG = 'org-1';
const UPSTREAM_KEY = 'sk-upstream-test';
const SONNET = 'claude-sonnet-4-5';
const sonnet = MODEL_PRICES.find((row) => row.match === 'sonnet')!;

const upstreamReply = (usage = { input_tokens: 1000, output_tokens: 500 }) =>
  new Response(JSON.stringify({ id: 'msg_1', model: SONNET, content: [], usage }), { headers: { 'content-type': 'application/json' } });

function setup(balance: number, reply: () => Response = upstreamReply) {
  const send = vi.fn(async () => reply());
  const ledger = { balance: vi.fn(async () => balance), debit: vi.fn(async (_org: string, amount: number) => amount) };
  const deps: ProxyDeps = { ledger, send: send as unknown as typeof fetch, upstream: { url: 'https://upstream.test', key: UPSTREAM_KEY }, newId: () => 'req-generated', buyUrl: 'https://oh.test/app/settings/billing' };

  return { deps, send, ledger };
}

const messages = (body: unknown = { model: SONNET, max_tokens: 64, messages: [{ role: 'user', content: 'hi' }] }, headers: Record<string, string> = {}) =>
  new Request('https://oh.test/api/v1/ai/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer user-jwt', ...headers }, body: JSON.stringify(body) });

describe('metered messages proxy', () => {
  it('refuses with 402 at zero balance and never calls the upstream', async () => {
    const { deps, send, ledger } = setup(0);

    const response = await forwardMessages(messages(), ORG, deps);

    expect(response.status).toBe(402);
    expect(await response.json()).toMatchObject({ type: 'error', error: { type: 'insufficient_credits', buy_url: 'https://oh.test/app/settings/billing' } });
    expect(send).not.toHaveBeenCalled();
    expect(ledger.debit).not.toHaveBeenCalled();
  });

  it('forwards with the Feega key and never the user token', async () => {
    const { deps, send } = setup(1000);

    await forwardMessages(messages(undefined, { 'anthropic-beta': 'prompt-caching-2024-07-31' }), ORG, deps);

    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    const headers = new Headers(init.headers);
    expect(url).toBe('https://upstream.test/v1/messages');
    expect(headers.get('x-api-key')).toBe(UPSTREAM_KEY);
    expect(headers.get('authorization')).toBeNull();
    expect(headers.get('anthropic-beta')).toBe('prompt-caching-2024-07-31');
    expect(headers.get('anthropic-version')).toBeTruthy();
  });

  it('debits the credits of the tokens the upstream reported', async () => {
    const { deps, ledger } = setup(1000);

    const response = await forwardMessages(messages(), ORG, deps);
    await response.text();

    const expected = Math.ceil((1000 * sonnet.input + 500 * sonnet.output) / 1_000_000);
    expect(ledger.debit).toHaveBeenCalledWith(ORG, expected, 'req-generated');
  });

  it('keys the debit on the id the caller sent so a retry cannot double charge', async () => {
    const { deps, ledger } = setup(1000);

    await (await forwardMessages(messages(undefined, { 'idempotency-key': 'retry-7' }), ORG, deps)).text();

    expect(ledger.debit).toHaveBeenCalledWith(ORG, expect.any(Number), 'retry-7');
  });

  it('refuses a model it has no price for before spending anything', async () => {
    const { deps, send } = setup(1000);

    const response = await forwardMessages(messages({ model: 'gpt-5', messages: [] }), ORG, deps);

    expect(response.status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });

  it('charges nothing when the upstream fails', async () => {
    const { deps, ledger } = setup(1000, () => new Response('{"type":"error"}', { status: 529, headers: { 'content-type': 'application/json' } }));

    const response = await forwardMessages(messages(), ORG, deps);
    await response.text();

    expect(response.status).toBe(529);
    expect(ledger.debit).not.toHaveBeenCalled();
  });

  it('answers 503 when the Feega upstream key is not set', async () => {
    const { deps, send } = setup(1000);

    const response = await forwardMessages(messages(), ORG, { ...deps, upstream: { ...deps.upstream, key: '' } });

    expect(response.status).toBe(503);
    expect(send).not.toHaveBeenCalled();
  });

  it('rejects a body that is not JSON', async () => {
    const { deps } = setup(1000);
    const bad = new Request('https://oh.test/api/v1/ai/v1/messages', { method: 'POST', body: 'nope' });

    expect((await forwardMessages(bad, ORG, deps)).status).toBe(400);
  });
});
