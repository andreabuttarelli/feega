import { describe, expect, it, vi } from 'vitest';
import type { Remote } from './remote-spec';
import { remoteReader } from './remote-reader';
import type { RemotePorts } from './remote-ports';

const clock = () => {
  let at = 1_000_000;

  return { now: () => at, tick: (seconds: number) => (at += seconds * 1000) };
};

const KEY = 'sk_live_abcdef123456';

const secrets = {
  value: (name: string) => {
    if (name !== 'STRIPE_KEY') {
      throw new Error(`Missing env var ${name}`);
    }

    return KEY;
  },
  scrub: (text: string) => text.split(KEY).join('***')
};

const setup = (ports: Partial<RemotePorts>) => {
  const time = clock();
  const full: RemotePorts = { http: vi.fn(), ...ports };

  return { time, reader: remoteReader({ ports: full, secrets, now: time.now }) };
};

const composio = (over: object = {}) => ({ kind: 'composio', tool: 'STRIPE_LIST_CHARGES', ...over }) as Remote;
const reply = (status: number, body: unknown) => ({ status, text: typeof body === 'string' ? body : JSON.stringify(body) });

describe('composio source', () => {
  it('calls the tool with its args and selects the rows', async () => {
    const run = vi.fn(async () => ({ data: [{ id: 'ch_1', amount: 500 }, { id: 'ch_2', amount: 900 }] }));
    const { reader } = setup({ composio: run });

    expect(await reader.read(composio({ args: { limit: 2 }, rows: '$.data[*]' }))).toEqual([{ id: 'ch_1', amount: 500 }, { id: 'ch_2', amount: 900 }]);
    expect(run).toHaveBeenCalledWith('STRIPE_LIST_CHARGES', { limit: 2 });
  });

  it('says so when the team has not connected apps', async () => {
    const { reader } = setup({});

    await expect(reader.read(composio())).rejects.toThrow('Connected apps are not available here. Sign in to Feega and connect the app in Connectors');
  });

  it('passes on what Composio refused', async () => {
    const { reader } = setup({
      composio: async () => {
        throw new Error('The app refused the call.');
      }
    });

    await expect(reader.read(composio())).rejects.toThrow('STRIPE_LIST_CHARGES failed: The app refused the call.');
  });
});

describe('http source', () => {
  const http = (over: object = {}) => ({ kind: 'http', url: 'https://api.example.com/v1/items?limit=3', ...over }) as Remote;

  it('sends the secret as a header and reads the rows', async () => {
    const send = vi.fn(async () => reply(200, { items: [{ n: 1 }, { n: 2 }] }));
    const { reader } = setup({ http: send });

    const rows = await reader.read(http({ rows: '$.items[*]', secrets: { authorization: { secret: 'STRIPE_KEY', prefix: 'Bearer ' } } }));

    expect(rows).toEqual([{ n: 1 }, { n: 2 }]);
    expect(send).toHaveBeenCalledWith({ url: 'https://api.example.com/v1/items?limit=3', method: 'GET', headers: { authorization: `Bearer ${KEY}` } });
  });

  it('names the missing secret', async () => {
    const { reader } = setup({ http: vi.fn() });

    await expect(reader.read(http({ secrets: { authorization: { secret: 'NOPE' } } }))).rejects.toThrow('Missing secret NOPE. Add it to .env or the team secrets');
  });

  it('turns a status, a bad body and a failed call into plain errors', async () => {
    await expect(setup({ http: async () => reply(401, '') }).reader.read(http())).rejects.toThrow('HTTP 401 from api.example.com');
    await expect(setup({ http: async () => reply(200, '<html>') }).reader.read(http())).rejects.toThrow('api.example.com did not return JSON');
    await expect(
      setup({
        http: async () => {
          throw new Error('timeout');
        }
      }).reader.read(http())
    ).rejects.toThrow('Could not reach api.example.com: timeout');
    await expect(setup({ http: async () => reply(200, { a: 1 }) }).reader.read(http({ rows: '$.nope[*]' }))).rejects.toThrow('Nothing at "$.nope[*]" in the data');
  });

  it('never lets a secret reach an error message', async () => {
    const { reader } = setup({
      http: async () => {
        throw new Error(`bad header Bearer ${KEY}`);
      }
    });

    await expect(reader.read(http({ secrets: { authorization: { secret: 'STRIPE_KEY', prefix: 'Bearer ' } } }))).rejects.toThrow(/bad header Bearer \*\*\*/);
  });
});

describe('mcp source', () => {
  it('calls the tool of the server and reads the rows', async () => {
    const call = vi.fn(async () => ({ results: [{ page: '/', views: 4 }] }));
    const { reader } = setup({ mcp: call });

    expect(await reader.read({ kind: 'mcp', server: 'posthog', tool: 'query', args: { q: 1 }, rows: '$.results[*]' } as Remote)).toEqual([{ page: '/', views: 4 }]);
    expect(call).toHaveBeenCalledWith('posthog', 'query', { q: 1 });
  });

  it('says so when there is no way to reach MCP servers', async () => {
    await expect(setup({}).reader.read({ kind: 'mcp', server: 's', tool: 't' } as Remote)).rejects.toThrow('MCP servers are not available here');
  });
});

describe('cache', () => {
  it('serves the same source from memory until its refresh passes', async () => {
    const run = vi.fn(async () => [{ n: 1 }]);
    const { reader, time } = setup({ composio: run });

    await reader.read(composio({ refresh: 60 }));
    time.tick(59);
    await reader.read(composio({ refresh: 60 }));
    expect(run).toHaveBeenCalledTimes(1);

    time.tick(2);
    await reader.read(composio({ refresh: 60 }));
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('refreshes every five minutes when the spec says nothing', async () => {
    const run = vi.fn(async () => [{ n: 1 }]);
    const { reader, time } = setup({ composio: run });

    await reader.read(composio());
    time.tick(299);
    await reader.read(composio());
    expect(run).toHaveBeenCalledTimes(1);

    time.tick(2);
    await reader.read(composio());
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('keeps sources apart and never caches a failure', async () => {
    const run = vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValue([{ n: 1 }]);
    const { reader } = setup({ composio: run });

    await expect(reader.read(composio())).rejects.toThrow('down');
    await reader.read(composio());
    await reader.read(composio({ args: { a: 1 } }));
    expect(run).toHaveBeenCalledTimes(3);
  });

  it('forgets everything on clear, as after an action', async () => {
    const run = vi.fn(async () => [{ n: 1 }]);
    const { reader } = setup({ composio: run });

    await reader.read(composio());
    reader.clear();
    await reader.read(composio());
    expect(run).toHaveBeenCalledTimes(2);
  });
});
