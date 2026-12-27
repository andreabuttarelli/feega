import { mkdirSync, mkdtempSync, rmSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request as httpRequest } from 'node:http';
import { connect } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { serveStatic, staticFolderOf, type Served } from './static-dev';

function site(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'static-'));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), body);
  }

  return dir;
}

describe('the folder a plain site lives in', () => {
  it('is the assets folder a Cloudflare wrangler.toml names', async () => {
    expect(await staticFolderOf(site({ 'wrangler.toml': 'name = "landing"\n[assets]\ndirectory = "./web"\n', 'web/index.html': 'x' }))).toBe('web');
  });

  it('is the Pages output folder a wrangler.toml names', async () => {
    expect(await staticFolderOf(site({ 'wrangler.toml': 'pages_build_output_dir = "site-out"\n', 'site-out/index.html': 'x' }))).toBe('site-out');
  });

  it('reads wrangler.jsonc too', async () => {
    expect(await staticFolderOf(site({ 'wrangler.jsonc': '{ // landing\n "assets": { "directory": "./static" } }', 'static/index.html': 'x' }))).toBe('static');
  });

  it('is a build folder when that is all there is', async () => {
    expect(await staticFolderOf(site({ 'dist/index.html': 'x' }))).toBe('dist');
    expect(await staticFolderOf(site({ 'build/index.html': 'x' }))).toBe('build');
    expect(await staticFolderOf(site({ 'out/index.html': 'x' }))).toBe('out');
  });

  it('is the root when it holds index.html', async () => {
    expect(await staticFolderOf(site({ 'index.html': '<h1>x</h1>' }))).toBe('');
  });

  it('is src for a project whose page sits there', async () => {
    expect(await staticFolderOf(site({ 'src/index.html': 'x', 'package.json': '{}' }))).toBe('src');
  });

  it('prefers the root over the folders below', async () => {
    expect(await staticFolderOf(site({ 'index.html': 'x', 'docs/index.html': 'y' }))).toBe('');
  });

  it('is the root for a single page that is not called index, as in a one-page tutorial', async () => {
    expect(await staticFolderOf(site({ 'tutorial.html': '<h1>x</h1>', 'style.css': '' }))).toBe('');
  });

  it('is none when two pages are there and none is the index, since neither is the front', async () => {
    expect(await staticFolderOf(site({ 'a.html': 'x', 'b.html': 'y' }))).toBeNull();
  });

  it('is none when no page is there', async () => {
    expect(await staticFolderOf(site({ 'readme.md': 'x' }))).toBeNull();
  });
});

describe('serving a plain site', () => {
  let served: Served | null = null;
  const start = async (files: Record<string, string>, folder = '') => (served = await serveStatic(join(site(files), folder)));
  const get = (path: string) => fetch(`${served!.url}${path.replace(/^\//, '')}`);

  afterEach(() => served?.close());

  it('answers the page at the root with its type', async () => {
    await start({ 'index.html': '<h1>hello</h1>' });
    const reply = await get('/');

    expect(reply.status).toBe(200);
    expect(reply.headers.get('content-type')).toContain('text/html');
    expect(await reply.text()).toBe('<h1>hello</h1>');
  });

  it('answers the root with the single page of a folder that has no index', async () => {
    await start({ 'tutorial.html': '<h1>only</h1>' });

    expect(await (await get('/')).text()).toBe('<h1>only</h1>');
  });

  it('answers files in folders, a folder with its index, and a missing file with 404', async () => {
    await start({ 'index.html': 'x', 'css/site.css': 'body{}', 'about/index.html': 'about' });

    expect((await get('/css/site.css')).headers.get('content-type')).toContain('text/css');
    expect(await (await get('/about/')).text()).toBe('about');
    expect((await get('/nope.html')).status).toBe(404);
  });

  it('serves only the folder it was given', async () => {
    await start({ 'index.html': 'x', 'src/index.html': 'in', 'secret.txt': 'out' }, 'src');

    expect(await (await get('/')).text()).toBe('in');
    expect((await get('/secret.txt')).status).toBe(404);
  });

  it('does not hand out a file that sits above the folder', async () => {
    await start({ 'src/index.html': 'in', 'secret.txt': 'out' }, 'src');

    expect(await (await get('/..%2fsecret.txt')).text()).not.toBe('out');
  });

  it('refuses to climb out of the folder, and never serves node_modules or dotfiles', async () => {
    await start({ 'index.html': 'x', '.env': 'KEY=1', 'node_modules/p/index.js': 'x' });

    expect((await get('/..%2f..%2fetc%2fpasswd')).status).not.toBe(200);
    expect((await get('/.env')).status).toBe(403);
    expect((await get('/node_modules/p/index.js')).status).toBe(403);
  });
});


describe('a plain site and the Host header', () => {
  it('refuses a foreign Host', async () => {
    const served = await serveStatic(site({ 'index.html': 'x' }));
    const { port } = served;
    const status = (host: string) =>
      new Promise<number>((resolve, reject) => {
        const req = httpRequest({ host: '127.0.0.1', port, path: '/', headers: { host } }, (res) => (res.resume(), resolve(res.statusCode ?? 0)));
        req.on('error', reject);
        req.end();
      });

    expect(await status(`localhost:${port}`)).toBe(200);
    expect(await status(`rebind.example:${port}`)).toBe(403);
    served.close();
  });
});


describe('a plain site and a link that leads out of its folder', () => {
  it('refuses to serve the file behind the link', async () => {
    const outside = site({ 'secret.txt': 'private' });
    const dir = site({ 'index.html': 'x' });
    symlinkSync(join(outside, 'secret.txt'), join(dir, 'leak.txt'));
    const served = await serveStatic(dir);

    const leak = await fetch(`${served.url}leak.txt`);

    expect(leak.status).toBe(403);
    expect(await leak.text()).not.toContain('private');
    served.close();
  });

  it('still serves a link that stays inside', async () => {
    const dir = site({ 'index.html': 'x', 'real.txt': 'fine' });
    symlinkSync(join(dir, 'real.txt'), join(dir, 'alias.txt'));
    const served = await serveStatic(dir);

    expect(await (await fetch(`${served.url}alias.txt`)).text()).toBe('fine');
    served.close();
  });
});

it('does not hold a large film in memory while a page has paused it', async () => {
  const FILM_BYTES = 200 * 1024 * 1024;
  const dir = site({ 'index.html': 'x', 'film.mp4': '' });
  truncateSync(join(dir, 'film.mp4'), FILM_BYTES);
  const served = await serveStatic(dir);
  const before = process.memoryUsage().arrayBuffers;
  const page = connect(served.port, '127.0.0.1');
  page.write(`GET /film.mp4 HTTP/1.1\r\nHost: 127.0.0.1:${served.port}\r\n\r\n`);
  await new Promise<void>((done) => page.once('data', () => (page.pause(), done())));

  expect(process.memoryUsage().arrayBuffers - before).toBeLessThan(FILM_BYTES / 4);
  page.destroy();
  served.close();
  rmSync(dir, { recursive: true });
});
