import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { editorServer, type EditorServer } from './editor-server';
import { Target, targetOfRequest } from './share/routes';

let home: string;
let server: EditorServer;

const rawGet = (path: string) =>
  new Promise<{ status: number; body: string; cache?: string; type?: string }>((resolve, reject) => {
    const { hostname, port } = new URL(server.url);
    request({ hostname, port, path }, (reply) => {
      let body = '';
      reply.on('data', (part) => (body += part));
      reply.on('end', () => resolve({ status: reply.statusCode ?? 0, body, cache: reply.headers['cache-control'], type: reply.headers['content-type'] }));
    })
      .on('error', reject)
      .end();
  });

beforeAll(async () => {
  home = await mkdtemp(join(tmpdir(), 'feega-assets-'));
  await mkdir(join(home, 'webview/panel-chunks'), { recursive: true });
  await writeFile(join(home, 'secret.js'), 'secret');
  await writeFile(join(home, 'webview/private.js'), 'secret');
  await writeFile(join(home, 'webview/panel.js'), 'entry');
  await writeFile(join(home, 'webview/panel.css'), 'style');
  await writeFile(join(home, 'webview/panel-chunks/FlowMap-0a1b2c3d.js'), 'chunk');
  await writeFile(join(home, 'webview/panel-chunks/FlowMap-0a1b2c3d.css'), 'body{}');
  await writeFile(join(home, 'webview/panel-chunks/bdo-grotesk-0a1b2c3d.woff2'), 'font');
  server = await editorServer(join(home, 'webview'), 0);
});

afterAll(async () => {
  await server.close();
  await rm(home, { recursive: true });
});

describe('the chunks of the editor', () => {
  it('serves a chunk for good and the entry never cached, so a tab cannot mix two versions', async () => {
    expect(await rawGet('/panel-chunks/FlowMap-0a1b2c3d.js')).toEqual({ status: 200, body: 'chunk', cache: 'private, max-age=31536000, immutable', type: 'text/javascript' });
    expect(await rawGet('/panel-chunks/FlowMap-0a1b2c3d.css')).toEqual({ status: 200, body: 'body{}', cache: 'private, max-age=31536000, immutable', type: 'text/css' });
    expect(await rawGet('/panel-chunks/bdo-grotesk-0a1b2c3d.woff2')).toEqual({ status: 200, body: 'font', cache: 'private, max-age=31536000, immutable', type: 'font/woff2' });
    expect((await rawGet('/panel.js')).cache).toBe('no-store');
    expect(await rawGet('/panel.css')).toEqual({ status: 200, body: 'style', cache: 'no-store', type: 'text/css' });
  });

  it('answers 404, not cached, for a chunk of another version', async () => {
    const reply = await rawGet('/panel-chunks/FlowMap-ffffffff.js');

    expect(reply.status).toBe(404);
    expect(reply.cache).toBe('no-store');
  });

  it.each(['/panel-chunks/../private.js', '/panel-chunks/../private.css', '/panel-chunks/%2e%2e/private.js', '/panel-chunks/..%2fprivate.js', '/panel-chunks/..%2f..%2fsecret.js', '/panel-chunks/..\\private.js', '/panel-chunks/', '/private.js'])('refuses %s', async (path) => {
    const reply = await rawGet(path);

    expect(reply.status).toBe(404);
    expect(reply.body).toBe('');
  });

  it('come from the editor, not from the app, when the editor is shared', () => {
    expect(targetOfRequest({ method: 'GET', path: '/panel-chunks/FlowMap-0a1b2c3d.js', headers: {} })).toBe(Target.Editor);
    expect(targetOfRequest({ method: 'GET', path: '/panel-chunks/FlowMap-0a1b2c3d.css', headers: {} })).toBe(Target.Editor);
    expect(targetOfRequest({ method: 'GET', path: '/assets/FlowMap-0a1b2c3d.js', headers: {} })).toBe(Target.App);
    expect(targetOfRequest({ method: 'GET', path: '/assets/FlowMap-0a1b2c3d.css', headers: {} })).toBe(Target.App);
  });
});
