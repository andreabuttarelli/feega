import { describe, expect, it } from 'vitest';
import { ActionKind, HttpMethod, parseAction, parseHttpUrl, parseRemote, parseSecrets, type BindScope } from './remote-spec';

const ok = <T>(result: { ok: true; value: T } | { ok: false; problem: string }): T => {
  if (!result.ok) {
    throw new Error(result.problem);
  }

  return result.value;
};

const problem = (result: { ok: boolean; problem?: string }) => (result.ok ? null : (result as { problem: string }).problem);

describe('parseHttpUrl', () => {
  it('takes an https address', () => {
    expect(ok(parseHttpUrl('https://api.example.com/v1/items?limit=5', 'x'))).toBe('https://api.example.com/v1/items?limit=5');
  });

  it.each(['http://api.example.com', 'ftp://x.test', '/relative', 'api.example.com'])('refuses %s', (url) => {
    expect(problem(parseHttpUrl(url, 'blocks[0].source.url'))).toMatch(/blocks\[0\].source.url must be an https address/);
  });

  it.each(['https://localhost/x', 'https://127.0.0.1/x', 'https://10.1.2.3/x', 'https://192.168.0.2/x', 'https://169.254.169.254/latest', 'https://printer.local/x', 'https://[::1]/x'])('refuses the local address %s', (url) => {
    expect(problem(parseHttpUrl(url, 'x'))).toMatch(/local or private address/);
  });

  it('refuses a password in the address and a secret in the query, and points to secrets', () => {
    expect(problem(parseHttpUrl('https://user:pass@api.example.com', 'x'))).toMatch(/secrets/);
    expect(problem(parseHttpUrl('https://api.example.com/v1?api_key=abc', 'x'))).toMatch(/secrets/);
    expect(problem(parseHttpUrl('https://api.example.com/v1?access_token=abc', 'x'))).toMatch(/secrets/);
  });
});

describe('parseSecrets', () => {
  it('maps a header to the name of a secret, with an optional prefix', () => {
    expect(ok(parseSecrets({ authorization: { secret: 'STRIPE_KEY', prefix: 'Bearer ' }, 'x-api-key': { secret: 'OTHER' } }, 'x'))).toEqual({ authorization: { secret: 'STRIPE_KEY', prefix: 'Bearer ' }, 'x-api-key': { secret: 'OTHER' } });
  });

  it('refuses a literal value in place of a secret name', () => {
    expect(problem(parseSecrets({ authorization: 'Bearer sk_live_123' }, 'blocks[0].source.secrets'))).toMatch(/blocks\[0\].source.secrets.authorization must be \{ "secret": "NAME" \}/);
    expect(problem(parseSecrets({ authorization: { secret: 'sk live' } }, 'x'))).toMatch(/must be the name of a secret/);
  });

  it('is empty when there is none', () => {
    expect(ok(parseSecrets(undefined, 'x'))).toBeUndefined();
  });
});

describe('parseRemote', () => {
  it('reads a Composio tool with args, a row selector and a refresh', () => {
    expect(ok(parseRemote({ kind: 'composio', tool: 'STRIPE_LIST_SUBSCRIPTIONS', args: { limit: 100 }, rows: '$.data[*]', refresh: 300 }, 'x'))).toEqual({ kind: 'composio', tool: 'STRIPE_LIST_SUBSCRIPTIONS', args: { limit: 100 }, rows: '$.data[*]', refresh: 300 });
  });

  it('reads an http source and an mcp source', () => {
    expect(ok(parseRemote({ kind: 'http', url: 'https://api.example.com/x', secrets: { authorization: { secret: 'K', prefix: 'Bearer ' } } }, 'x'))).toMatchObject({ kind: 'http', url: 'https://api.example.com/x' });
    expect(ok(parseRemote({ kind: 'mcp', server: 'posthog', tool: 'query', args: { q: 1 } }, 'x'))).toMatchObject({ kind: 'mcp', server: 'posthog', tool: 'query' });
  });

  it('refuses literal headers or keys, and points to secrets', () => {
    expect(problem(parseRemote({ kind: 'http', url: 'https://api.example.com/x', headers: { authorization: 'Bearer sk_live_1' } }, 'blocks[0].source'))).toMatch(/blocks\[0\].source.headers is not allowed.*secrets/);
    expect(problem(parseRemote({ kind: 'composio', tool: 'T', apiKey: 'sk_live_1' }, 'x'))).toMatch(/x.apiKey is not allowed/);
    expect(problem(parseAction({ kind: 'http', url: 'https://api.example.com/x', headers: { a: 'b' } }, 'a', { row: false, input: [] }))).toMatch(/a.headers is not allowed/);
  });

  it('says what is missing', () => {
    expect(problem(parseRemote({ kind: 'composio' }, 'blocks[0].source'))).toMatch(/blocks\[0\].source.tool must be the slug of a Composio tool/);
    expect(problem(parseRemote({ kind: 'mcp', tool: 't' }, 'x'))).toMatch(/x.server/);
    expect(problem(parseRemote({ kind: 'composio', tool: 't', args: 'x' }, 'x'))).toMatch(/x.args must be an object/);
    expect(problem(parseRemote({ kind: 'composio', tool: 't', refresh: 2 }, 'x'))).toMatch(/x.refresh must be a number of seconds from 10 to 86400/);
    expect(problem(parseRemote({ kind: 'composio', tool: 't', rows: '$..x' }, 'x'))).toMatch(/x.rows is not a path/);
  });
});

describe('parseAction', () => {
  const nothing: BindScope = { row: false, input: [] };
  const withRow: BindScope = { row: true, input: [] };
  const withInput: BindScope = { row: false, input: ['email'] };

  it('reads a Composio action with bindings from the row', () => {
    const action = ok(parseAction({ kind: 'composio', tool: 'STRIPE_CREATE_REFUND', args: { charge: '{{row.id}}', amount: '{{row.amount}}' } }, 'a', withRow));

    expect(action).toEqual({ kind: ActionKind.Composio, tool: 'STRIPE_CREATE_REFUND', args: { charge: '{{row.id}}', amount: '{{row.amount}}' } });
  });

  it('reads an http action, POST by default, and an mcp action', () => {
    expect(ok(parseAction({ kind: 'http', url: 'https://api.example.com/x', body: { email: '{{input.email}}' } }, 'a', withInput))).toMatchObject({ kind: ActionKind.Http, method: HttpMethod.Post });
    expect(ok(parseAction({ kind: 'mcp', server: 's', tool: 't' }, 'a', nothing))).toMatchObject({ kind: ActionKind.Mcp, args: {} });
  });

  it('refuses a binding the block cannot fill', () => {
    expect(problem(parseAction({ kind: 'composio', tool: 't', args: { a: '{{row.id}}' } }, 'blocks[2].action', nothing))).toMatch(/blocks\[2\].action uses \{\{row.id\}\}, but this block has no row/);
    expect(problem(parseAction({ kind: 'composio', tool: 't', args: { a: '{{input.x}}' } }, 'a', withRow))).toMatch(/uses \{\{input.x\}\}, but this block has no form/);
    expect(problem(parseAction({ kind: 'composio', tool: 't', args: { a: '{{input.nope}}' } }, 'a', withInput))).toMatch(/no field named "nope"/);
    expect(problem(parseAction({ kind: 'composio', tool: 't', args: { a: '{{env.KEY}}' } }, 'a', withRow))).toMatch(/only \{\{row.name\}\} and \{\{input.name\}\}/);
  });

  it('finds a binding inside an address and nested values', () => {
    expect(problem(parseAction({ kind: 'http', url: 'https://api.example.com/{{row.nope}}', method: 'DELETE' }, 'a', withRow))).toBeNull();
    expect(problem(parseAction({ kind: 'composio', tool: 't', args: { deep: { list: ['{{input.x}}'] } } }, 'a', withRow))).toMatch(/input.x/);
  });

  it('accepts safe read only on a GET request or a tool', () => {
    expect(ok(parseAction({ kind: 'http', url: 'https://api.example.com/x', method: 'GET', safe: 'read' }, 'a', nothing))).toMatchObject({ safe: 'read' });
    expect(problem(parseAction({ kind: 'http', url: 'https://api.example.com/x', method: 'POST', safe: 'read' }, 'a', nothing))).toMatch(/a.safe is read only for a GET request/);
    expect(problem(parseAction({ kind: 'composio', tool: 't', safe: 'write' }, 'a', nothing))).toMatch(/a.safe can only be read/);
  });

  it('refuses a method it does not know and a missing tool', () => {
    expect(problem(parseAction({ kind: 'http', url: 'https://api.example.com/x', method: 'TRACE' }, 'a', nothing))).toMatch(/a.method must be one of/);
    expect(problem(parseAction({ kind: 'script', code: 'x' }, 'a', nothing))).toMatch(/a.kind must be one of composio, http, mcp/);
  });
});
