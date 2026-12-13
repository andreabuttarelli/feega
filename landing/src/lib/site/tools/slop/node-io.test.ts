import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { gzipSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CheckError, Refusal } from './guard';
import { createNodeFetcher } from './node-io';

let server: Server;
let base = '';

beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.url === '/gz') {
      res.writeHead(200, { 'content-type': 'text/html', 'content-encoding': 'gzip' });
      res.end(gzipSync('<p>zipped</p>'));
      return;
    }

    if (req.url === '/big') {
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end('x'.repeat(5000));
      return;
    }

    if (req.url === '/hang') {
      return;
    }

    if (req.url === '/go') {
      res.writeHead(302, { location: 'http://10.0.0.1/' });
      res.end();
      return;
    }

    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end('<p>héllo</p>');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
  server.closeAllConnections();
  server.close();
});

const signal = () => AbortSignal.timeout(2000);

describe('the node fetcher with private hosts allowed', () => {
  const fetcher = createNodeFetcher({ allowPrivate: true, maxBytes: 1000 });

  it('reads a page as utf-8', async () => {
    const res = await fetcher(new URL(`${base}/`), signal());

    expect(res).toMatchObject({ status: 200, body: '<p>héllo</p>' });
    expect(res.headers['content-type']).toMatch(/text\/html/);
  });

  it('unzips gzip', async () => {
    expect((await fetcher(new URL(`${base}/gz`), signal())).body).toBe('<p>zipped</p>');
  });

  it('refuses a body over the cap', async () => {
    await expect(fetcher(new URL(`${base}/big`), signal())).rejects.toMatchObject({ refusal: Refusal.TooLarge });
  });

  it('returns a redirect as is, without following', async () => {
    const res = await fetcher(new URL(`${base}/go`), signal());

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('http://10.0.0.1/');
  });

  it('times out on a server that never answers', async () => {
    await expect(fetcher(new URL(`${base}/hang`), AbortSignal.timeout(150))).rejects.toMatchObject({ refusal: Refusal.Timeout });
  });
});

describe('the node fetcher as deployed', () => {
  it('cannot reach loopback even by a name that resolves to it', async () => {
    const port = new URL(base).port;
    const error = await createNodeFetcher()(new URL(`http://localhost:${port}/`), signal()).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(CheckError);
    expect((error as CheckError).refusal).toBe(Refusal.PrivateAddress);
  });
});
