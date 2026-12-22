import { createServer, type Server } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { editorSiteUrl, editorUrlFor } from './editor-site';

const servers: Server[] = [];

const listenOnV6 = () =>
  new Promise<number>((resolve, reject) => {
    const server = createServer();
    servers.push(server);
    server.once('error', reject);
    server.listen(0, '::1', () => resolve((server.address() as { port: number }).port));
  });

afterEach(() => servers.splice(0).forEach((server) => server.close()));

describe('editorSiteUrl', () => {
  it('serves the editor from localhost so it never shares a site with the app on 127.0.0.1', () => {
    expect(editorSiteUrl('http://127.0.0.1:4100/')).toBe('http://localhost:4100/');
  });

  it('leaves a url it cannot parse alone', () => {
    expect(editorSiteUrl('not a url')).toBe('not a url');
  });
});

describe('editorUrlFor', () => {
  it('uses localhost when nothing else answers on that port over IPv6', async () => {
    expect(await editorUrlFor('http://127.0.0.1:1/')).toBe('http://localhost:1/');
  });

  it('keeps 127.0.0.1 when another program already listens on that port over IPv6', async () => {
    const port = await listenOnV6();

    expect(await editorUrlFor(`http://127.0.0.1:${port}/`)).toBe(`http://127.0.0.1:${port}/`);
  });
});
