import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setDefaultResultOrder } from 'node:dns';
import { createServer, setDefaultAutoSelectFamily, type Server } from 'node:net';
import { reachableLoopback } from './dev-proxy';

const open: Server[] = [];

beforeEach(() => {
  setDefaultAutoSelectFamily(false);
  setDefaultResultOrder('ipv4first');
});

afterEach(() => {
  open.splice(0).forEach((server) => server.close());
  setDefaultAutoSelectFamily(true);
  setDefaultResultOrder('verbatim');
});

const listening = (host: string) =>
  new Promise<number>((resolve) => {
    const server = createServer().listen(0, host, () => resolve((server.address() as { port: number }).port));
    open.push(server);
  });

describe('reachableLoopback in a runtime that resolves localhost to IPv4 only, like Electron', () => {
  it('sends the browser to localhost when the dev server listens only on IPv6, as Vite does on macOS', async () => {
    const port = await listening('::1');

    expect(await reachableLoopback(`http://127.0.0.1:${port}/login`)).toBe(`http://localhost:${port}/login`);
  });

  it('keeps 127.0.0.1 when the dev server listens there', async () => {
    const port = await listening('127.0.0.1');

    expect(await reachableLoopback(`http://127.0.0.1:${port}/login`)).toBe(`http://127.0.0.1:${port}/login`);
  });
});
