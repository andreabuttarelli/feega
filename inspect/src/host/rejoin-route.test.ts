import { createServer, request as send, type Server } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { REJOIN_PATH, rejoinRoute, type Rejoined } from './rejoin-route';

const TOKEN = 'secret-token-123';
const SHARE = { sid: 'sid2', hostToken: 'ht2', url: 'https://abc.sessions.test', expiresAt: '2030-01-01T00:00:00.000Z' };

const servers: Server[] = [];
afterEach(() => servers.splice(0).forEach((server) => server.close()));

async function rig(swap: (share: Rejoined) => Promise<boolean>) {
  const route = rejoinRoute({ token: TOKEN, swap });
  const server = createServer(async (request, response) => {
    if (!(await route(request, response))) {
      response.writeHead(404).end('other');
    }
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;

  const call = (path: string, init: { method?: string; token?: string | null; body?: string } = {}) =>
    new Promise<{ status: number; text: string }>((resolve, reject) => {
      const headers: Record<string, string> = init.token === null ? {} : { authorization: `Bearer ${init.token ?? TOKEN}` };
      const asked = send({ host: '127.0.0.1', port, path, method: init.method ?? 'POST', headers }, (response) => {
        let text = '';
        response.on('data', (chunk) => (text += chunk));
        response.on('end', () => resolve({ status: response.statusCode ?? 0, text }));
      });
      asked.on('error', reject);
      asked.end(init.method === 'GET' ? undefined : (init.body ?? JSON.stringify(SHARE)));
    });

  return { call };
}

describe('the message that gives a running host a new share', () => {
  it('hands the new share to the host and says so', async () => {
    const seen: Rejoined[] = [];
    const { call } = await rig(async (share) => (seen.push(share), true));

    const answered = await call(REJOIN_PATH);

    expect(answered.status).toBe(200);
    expect(seen).toEqual([SHARE]);
  });

  it('refuses a caller without the token, or with the wrong one, and never touches the share', async () => {
    const seen: Rejoined[] = [];
    const { call } = await rig(async (share) => (seen.push(share), true));

    expect((await call(REJOIN_PATH, { token: null })).status).toBe(401);
    expect((await call(REJOIN_PATH, { token: 'nope' })).status).toBe(401);
    expect(seen).toEqual([]);
  });

  it('refuses a body that is not a share', async () => {
    const { call } = await rig(async () => true);

    expect((await call(REJOIN_PATH, { body: 'not json' })).status).toBe(400);
    expect((await call(REJOIN_PATH, { body: JSON.stringify({ sid: 'x' }) })).status).toBe(400);
  });

  it('says it did not take the share, so the caller can restart the host', async () => {
    const { call } = await rig(async () => false);

    expect((await call(REJOIN_PATH)).status).toBe(409);
  });

  it('says so when the swap throws', async () => {
    const { call } = await rig(async () => {
      throw new Error('relay down');
    });

    expect((await call(REJOIN_PATH)).status).toBe(500);
  });

  it('leaves every other request to the server', async () => {
    const { call } = await rig(async () => true);

    expect((await call('/', { method: 'GET', token: null })).text).toBe('other');
    expect((await call(REJOIN_PATH, { method: 'GET' })).text).toBe('other');
  });
});
