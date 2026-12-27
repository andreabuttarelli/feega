import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { devProxy } from './dev-proxy';
import { folderServer } from './folder-server';

const FRAME = '.feega/boards/posters/one.html';

let root = '';
let base = '';
let close: () => void = () => undefined;

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'folder-'));
  mkdirSync(join(root, '.feega/boards/posters'), { recursive: true });
  writeFileSync(join(root, FRAME), '<div style="width: 100px; height: 50px">\n  <h1>Hello</h1>\n</div>');
  writeFileSync(join(root, 'cat.png'), 'png');
  writeFileSync(join(root, 'passwords.txt'), 'secret');
  writeFileSync(join(root, '.env'), 'KEY=1');
  const running = await folderServer(root, tmpdir());
  base = running.url.replace(/\/$/, '');
  close = running.stop;
});

afterEach(() => close());

const statusOf = async (path: string) => (await fetch(`${base}${path}`)).status;

const mount = (file: string) => `/__feega/mount?${new URLSearchParams({ file, name: '', bare: '1', live: '1' })}`;

describe('a frame in a folder without an app', () => {
  it('is drawn with its places in the source and the editing bridge', async () => {
    const page = await (await fetch(`${base}${mount(FRAME)}`)).text();

    expect(page).toContain(`<h1 data-feega-src="${FRAME}:2:3">Hello</h1>`);
    expect(page).toContain('/__feega/bridge.js');
    expect(page).toContain('/__feega/mount-runtime.js');
  });

  it('is drawn even when asked for just before it is written', async () => {
    const asked = fetch(`${base}${mount(FRAME.replace('one', 'two'))}`);
    setTimeout(() => writeFileSync(join(root, FRAME.replace('one', 'two')), '<h1>Late</h1>'), 300);

    expect(await (await asked).text()).toContain('Late');
  });

  it('shows the pictures of the folder', async () => {
    expect(await (await fetch(`${base}/__feega/folder/cat.png`)).text()).toBe('png');
  });

  it('gives no other file of the folder', async () => {
    symlinkSync('/etc/hosts', join(root, 'hosts.png'));

    for (const path of ['/passwords.txt', '/__feega/folder/passwords.txt', '/__feega/folder/.env', '/__feega/folder/%2e%2e/x.png', '/__feega/folder/hosts.png', '/']) {
      expect(await statusOf(path)).toBeGreaterThanOrEqual(400);
    }
  });

  it('draws only frames of a board', async () => {
    writeFileSync(join(root, 'notes.html'), 'private');
    symlinkSync('/etc/hosts', join(root, '.feega/boards/posters/two.html'));

    for (const file of ['notes.html', '../x.html', '.feega/boards/../../notes.html', '.feega/boards/posters/two.html', '/etc/hosts.html']) {
      expect(await statusOf(mount(file))).toBeGreaterThanOrEqual(400);
    }
  });
});

describe('an html frame in a project with an app', () => {
  it('is drawn by Feega while the other frames go to the app', async () => {
    const app: Server = createServer((req, res) => res.writeHead(200, { 'content-type': 'text/plain' }).end(`app ${req.url}`));
    await new Promise<void>((done) => app.listen(0, '127.0.0.1', done));
    const proxy = await devProxy(`http://127.0.0.1:${(app.address() as { port: number }).port}`, tmpdir(), undefined, { folder: root });

    expect(await (await fetch(`${proxy.url}${mount(FRAME).slice(1)}`)).text()).toContain('Hello');
    expect(await (await fetch(`${proxy.url}${mount('.feega/boards/posters/one.tsx').slice(1)}`)).text()).toContain('app /__feega/mount');
    proxy.close();
    app.close();
  });
});
