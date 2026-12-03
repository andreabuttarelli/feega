import { createServer, type Server } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { pageAnswers } from './page-answers';

const servers: Server[] = [];

async function serve(status: number): Promise<string> {
  const server = createServer((_req, res) => res.writeHead(status).end());
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  return `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
}

afterEach(() => servers.splice(0).forEach((s) => s.close()));

describe('pageAnswers', () => {
  it('accepts a page that loads', async () => {
    expect(await pageAnswers(await serve(200))).toBe(true);
  });

  it('refuses a page the server rejects', async () => {
    expect(await pageAnswers(await serve(401))).toBe(false);
  });

  it('refuses a server that is gone', async () => {
    expect(await pageAnswers('http://127.0.0.1:1/')).toBe(false);
  });
});
