import { createServer, type IncomingMessage, type Server } from 'node:http';

export type Call = { method: string; path: string; headers: Headers; body: Buffer };

export type Handler = (call: Call) => Promise<Response>;

export type World = { url: string; close: () => Promise<void> };

const NOT_FOUND = 404;
const BAD_GATEWAY = 502;
const DROPPED_HEADERS = new Set(['host', 'connection', 'content-length', 'transfer-encoding']);
const NO_BODY_STATUS = new Set([101, 204, 205, 304]);

const bodyOf = async (req: IncomingMessage): Promise<Buffer> => {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(chunk as Buffer);
  }

  return Buffer.concat(chunks);
};

const headersOf = (req: IncomingMessage): Headers => {
  const headers = new Headers();
  Object.entries(req.headers).forEach(([name, value]) => [value].flat().forEach((one) => one !== undefined && headers.append(name, one)));

  return headers;
};

export const forward = (call: Call, origin: string, headers: Headers = call.headers): Promise<Response> => {
  const kept = new Headers();
  headers.forEach((value, name) => DROPPED_HEADERS.has(name) || kept.set(name, value));
  const hasBody = call.method !== 'GET' && call.method !== 'HEAD';

  return fetch(`${origin}${call.path}`, { method: call.method, headers: kept, redirect: 'manual', ...(hasBody && call.body.length > 0 && { body: new Uint8Array(call.body) }) });
};

export async function startWorld(port: number, handlers: Record<string, Handler>, log: (line: string) => void): Promise<World & { server: Server }> {
  const server = createServer(async (req, res) => {
    const [, host, ...rest] = (req.url ?? '').split('/');
    const handler = handlers[host];
    const path = `/${rest.join('/')}`;
    log(`${req.method} ${host}${path}`);
    if (!handler) {
      res.writeHead(NOT_FOUND).end(`no world for ${host}`);

      return;
    }

    try {
      const reply = await handler({ method: req.method ?? 'GET', path, headers: headersOf(req), body: await bodyOf(req) });
      const cookies = reply.headers.getSetCookie();
      const headers: Record<string, string | string[]> = {};
      reply.headers.forEach((value, name) => DROPPED_HEADERS.has(name) || name === 'set-cookie' || name === 'content-encoding' || (headers[name] = value));
      res.writeHead(reply.status, cookies.length ? { ...headers, 'set-cookie': cookies } : headers);
      res.end(NO_BODY_STATUS.has(reply.status) ? undefined : Buffer.from(await reply.arrayBuffer()));
    } catch (error) {
      log(`world error ${host}${path}: ${error instanceof Error ? error.message : String(error)}`);
      res.writeHead(BAD_GATEWAY).end('world error');
    }
  });

  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));

  return { server, url: `http://127.0.0.1:${port}`, close: () => new Promise<void>((resolve) => server.close(() => resolve())) };
}
