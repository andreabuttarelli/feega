import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export type Recorded = { method: string; path: string; query: URLSearchParams; form: URLSearchParams };

type Reply = (request: Recorded) => unknown | Promise<unknown>;

export type FakeStripe = { url: string; requests: Recorded[]; routes: Map<string, Reply>; close: () => Promise<void> };

const key = (method: string, path: string) => `${method} ${path}`;

export async function startFakeStripe(): Promise<FakeStripe> {
  const requests: Recorded[] = [];
  const routes = new Map<string, Reply>();

  const server: Server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', async () => {
      const url = new URL(req.url ?? '/', 'http://fake');
      const recorded: Recorded = { method: req.method ?? 'GET', path: url.pathname, query: url.searchParams, form: new URLSearchParams(Buffer.concat(chunks).toString()) };
      requests.push(recorded);

      const reply = routes.get(key(recorded.method, recorded.path));
      res.setHeader('content-type', 'application/json');
      res.statusCode = reply ? 200 : 404;
      res.end(JSON.stringify(reply ? await reply(recorded) : { error: { type: 'invalid_request_error', message: `no fake for ${recorded.method} ${recorded.path}` } }));
    });
  });

  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address() as AddressInfo;

  return { url: `http://127.0.0.1:${port}`, requests, routes, close: () => new Promise((done) => server.close(() => done())) };
}

export const on = (fake: FakeStripe, method: string, path: string, reply: Reply | unknown) => {
  fake.routes.set(key(method, path), typeof reply === 'function' ? (reply as Reply) : () => reply);
};

export const callsTo = (fake: FakeStripe, method: string, path: string): Recorded[] => fake.requests.filter((r) => r.method === method && r.path === path);
