import { describe, expect, it, vi } from 'vitest';
import { bindAction, previewOf, runAction } from './action-run';
import { ActionKind, HttpMethod, type Action } from './remote-spec';
import type { RemotePorts } from './remote-ports';

const KEY = 'sk_live_abcdef123456';
const secrets = {
  value: (name: string) => {
    if (name !== 'STRIPE_KEY') {
      throw new Error('missing');
    }

    return KEY;
  },
  scrub: (text: string) => text.split(KEY).join('***')
};

const refund: Action = { kind: ActionKind.Composio, tool: 'STRIPE_CREATE_REFUND', args: { charge: '{{row.id}}', amount: '{{row.amount}}', note: 'Refund of {{row.id}} for {{input.why}}' } };

describe('bindAction', () => {
  it('fills the row and the input, and keeps a whole value its type', () => {
    const bound = bindAction(refund, { row: { id: 'ch_1', amount: 500 }, input: { why: 'duplicate' } });

    expect(bound).toEqual({ kind: ActionKind.Composio, tool: 'STRIPE_CREATE_REFUND', args: { charge: 'ch_1', amount: 500, note: 'Refund of ch_1 for duplicate' } });
  });

  it('fills nested values, the url and the body', () => {
    const bound = bindAction({ kind: ActionKind.Http, method: HttpMethod.Delete, url: 'https://api.example.com/items/{{row.id}}', body: { list: ['{{row.id}}'] } }, { row: { id: 'a b' }, input: {} });

    expect(bound).toMatchObject({ url: 'https://api.example.com/items/a%20b', body: { list: ['a b'] } });
  });

  it('says which column the row lacks', () => {
    expect(() => bindAction(refund, { row: { id: 'ch_1' }, input: { why: 'x' } })).toThrow('The row has no column "amount"');
    expect(() => bindAction(refund, { row: { id: 'ch_1', amount: 1 }, input: {} })).toThrow('The form has no value for "why"');
  });
});

describe('previewOf', () => {
  it('shows the exact target and payload of a Composio call', () => {
    expect(previewOf(bindAction(refund, { row: { id: 'ch_1', amount: 500 }, input: { why: 'x' } }))).toEqual({ target: 'Composio tool STRIPE_CREATE_REFUND', payload: { charge: 'ch_1', amount: 500, note: 'Refund of ch_1 for x' } });
  });

  it('shows the method and address of an http call, and the server of an mcp call', () => {
    expect(previewOf({ kind: ActionKind.Http, method: HttpMethod.Post, url: 'https://api.example.com/x', body: { a: 1 } })).toEqual({ target: 'POST https://api.example.com/x', payload: { a: 1 } });
    expect(previewOf({ kind: ActionKind.Mcp, server: 'posthog', tool: 'flag', args: { on: true } })).toEqual({ target: 'MCP posthog.flag', payload: { on: true } });
  });
});

describe('runAction', () => {
  const at = () => Date.parse('2026-12-20T12:00:00Z');
  const setup = (ports: Partial<RemotePorts>) => {
    const lines: string[] = [];

    return { lines, deps: { ports: { http: vi.fn(), ...ports } as RemotePorts, secrets, now: at, log: async (line: string) => void lines.push(line) } };
  };

  it('calls the tool, returns what it answered and logs the run', async () => {
    const { deps, lines } = setup({ composio: async () => ({ id: 're_1' }) });
    const outcome = await runAction(bindAction(refund, { row: { id: 'ch_1', amount: 500 }, input: { why: 'x' } }), deps);

    expect(outcome).toEqual({ ok: true, message: 'Done', data: { id: 're_1' } });
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0])).toEqual({ at: '2026-12-20T12:00:00.000Z', actor: 'owner', input: expect.stringMatching(/^[0-9a-f]{16}$/), ms: expect.any(Number), target: 'Composio tool STRIPE_CREATE_REFUND', payload: { charge: 'ch_1', amount: 500, note: 'Refund of ch_1 for x' }, ok: true, result: { id: 're_1' } });
  });

  it('reports a failure, logs it, and does not throw', async () => {
    const { deps, lines } = setup({
      composio: async () => {
        throw new Error('card already refunded');
      }
    });
    const outcome = await runAction({ kind: ActionKind.Composio, tool: 'STRIPE_CREATE_REFUND', args: {} }, deps);

    expect(outcome).toEqual({ ok: false, message: 'STRIPE_CREATE_REFUND failed: card already refunded' });
    expect(JSON.parse(lines[0])).toMatchObject({ ok: false, error: 'STRIPE_CREATE_REFUND failed: card already refunded' });
  });

  it('masks secrets and credential-looking keys in the log', async () => {
    const { deps, lines } = setup({ composio: async () => ({ echoed: `token ${KEY}`, api_key: 'zzz' }) });
    await runAction({ kind: ActionKind.Composio, tool: 'T', args: { password: 'hunter2', note: `see ${KEY}`, ok: 1 } }, deps);

    const line = lines[0];
    expect(line).not.toContain(KEY);
    expect(line).not.toContain('hunter2');
    expect(line).not.toContain('zzz');
    expect(JSON.parse(line).payload).toEqual({ password: '***', note: 'see ***', ok: 1 });
  });

  it('sends an http action with its secret header and does not log the header', async () => {
    const send = vi.fn(async () => ({ status: 200, text: '{"ok":true}' }));
    const { deps, lines } = setup({ http: send });
    await runAction({ kind: ActionKind.Http, method: HttpMethod.Post, url: 'https://api.example.com/x', body: { a: 1 }, secrets: { authorization: { secret: 'STRIPE_KEY', prefix: 'Bearer ' } } }, deps);

    expect(send).toHaveBeenCalledWith({ url: 'https://api.example.com/x', method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` }, body: '{"a":1}' });
    expect(lines[0]).not.toContain(KEY);
  });

  it('refuses to call an address that a binding turned local, and logs the refusal', async () => {
    const { deps, lines } = setup({});
    const bound = bindAction({ kind: ActionKind.Http, method: HttpMethod.Post, url: 'https://{{row.host}}/x' }, { row: { host: '127.0.0.1' }, input: {} });
    const outcome = await runAction(bound, deps);

    expect(outcome).toMatchObject({ ok: false, message: expect.stringMatching(/local or private address/) });
    expect(JSON.parse(lines[0])).toMatchObject({ ok: false });
  });

  it('keeps a long result short in the log', async () => {
    const { deps, lines } = setup({ composio: async () => ({ big: 'x'.repeat(5000) }) });
    await runAction({ kind: ActionKind.Composio, tool: 'T', args: {} }, deps);

    expect(lines[0].length).toBeLessThan(1500);
  });
});
