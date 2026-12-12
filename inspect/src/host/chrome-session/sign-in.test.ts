import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { listen } from '../../../test/fixtures/auth-apps/apps';
import { cookiesDb, FIXTURE_PASSWORD } from '../../../test/fixtures/chrome-cookies/make';
import { binaryCookies } from '../../../test/fixtures/chrome-cookies/safari';
import { Browser, Problem, type SignInView } from '../../messages';
import { devProxy } from '../dev-proxy';
import { signIn } from './sign-in';

const open: Array<{ close: () => void }> = [];

afterEach(() => open.splice(0).forEach((s) => s.close()));

const sessionApp = () => createServer((req, res) => (req.headers.cookie ?? '').includes('sid=chrome-session') ? res.writeHead(200).end('dashboard') : res.writeHead(401).end('sign in'));

function write(home: string, path: string, bytes: Uint8Array) {
  const file = join(home, 'Library', path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, bytes);
}

async function setup(answered = false) {
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  const apps = mkdtempSync(join(tmpdir(), 'apps-'));
  mkdirSync(join(apps, 'Safari.app'));
  const app = sessionApp();
  open.push(app);
  const proxy = await devProxy(await listen(app), tmpdir());
  open.push(proxy);
  const asked: string[] = [];
  const views: SignInView[] = [];
  let remembered = answered;
  const flow = signIn({
    home,
    apps,
    password: async (service) => (asked.push(service), FIXTURE_PASSWORD),
    target: () => ({ jar: proxy.jar, upstream: `http://localhost:${new URL(proxy.url).port}/` }),
    answered: { get: () => remembered, set: async (value) => void (remembered = value) },
    post: (view) => views.push(view)
  });
  const status = async () => (await fetch(`${new URL(proxy.url).origin}/`)).status;

  return { home, flow, status, asked, views, proxy };
}

describe('signIn with the sign-in of a browser', () => {
  it('the preview gets 200 after Chrome is synced and 401 again after Forget', async () => {
    const { home, flow, status, asked } = await setup();
    write(home, 'Application Support/Google/Chrome/Default/Network/Cookies', await cookiesDb([{ host: 'localhost', name: 'sid', value: 'chrome-session' }, { host: 'example.com', name: 'bank', value: 'x' }]));

    expect(await status()).toBe(401);
    await flow.sync(Browser.Chrome);
    expect(await status()).toBe(200);
    await flow.forget();

    expect(await status()).toBe(401);
    expect(asked).toEqual(['Chrome Safe Storage']);
  });

  it('syncs Safari the same way', async () => {
    const { home, flow, status } = await setup();
    write(home, 'Containers/com.apple.Safari/Data/Library/Cookies/Cookies.binarycookies', binaryCookies([[{ host: 'localhost', name: 'sid', value: 'chrome-session' }]]));

    await flow.sync(Browser.Safari);

    expect(await status()).toBe(200);
  });

  it('shares only name, value and path with the proxy, and nothing of other hosts', async () => {
    const { home, flow, proxy } = await setup();
    write(home, 'Application Support/Google/Chrome/Default/Cookies', await cookiesDb([{ host: 'localhost', name: 'sid', value: 'chrome-session' }, { host: 'example.com', name: 'bank', value: 'x' }]));

    await flow.sync(Browser.Chrome);

    expect(proxy.jar.header(undefined, '/')).toBe('sid=chrome-session');
  });

  it('reports what is installed, nothing synced and not asked yet', async () => {
    const { home, flow } = await setup();
    write(home, 'Application Support/Arc/User Data/Default/Cookies', await cookiesDb([]));

    expect(await flow.view()).toEqual({ installed: [Browser.Safari, Browser.Arc], synced: null, asked: false, problem: null });
  });

  it('marks the synced browser and counts the question as answered', async () => {
    const { home, flow, views } = await setup();
    write(home, 'Application Support/Google/Chrome/Default/Cookies', await cookiesDb([{ host: 'localhost', name: 'sid', value: 'chrome-session' }]));

    await flow.sync(Browser.Chrome);

    expect(views.at(-1)).toMatchObject({ synced: Browser.Chrome, asked: true, problem: null });
  });

  it('keeps the question open and names the problem when Safari has no cookie file', async () => {
    const { flow, views } = await setup();

    await flow.sync(Browser.Safari);

    expect(views.at(-1)).toMatchObject({ synced: null, asked: false, problem: Problem.NoCookies });
  });

  it('Not now is remembered', async () => {
    const { flow, views } = await setup();

    await flow.skip();

    expect(views.at(-1)?.asked).toBe(true);
    expect((await flow.view()).asked).toBe(true);
  });

  it('a project that answered once is never asked again', async () => {
    const { flow } = await setup(true);

    expect((await flow.view()).asked).toBe(true);
  });

  it('keeps the sign-in when the dev server restarts', async () => {
    const { home, flow, proxy } = await setup();
    write(home, 'Application Support/Google/Chrome/Default/Cookies', await cookiesDb([{ host: 'localhost', name: 'sid', value: 'chrome-session' }]));
    await flow.sync(Browser.Chrome);

    proxy.jar.clear();
    await flow.attach();

    expect(proxy.jar.header(undefined, '/')).toBe('sid=chrome-session');
  });

  it('does nothing without a running app', async () => {
    const flow = signIn({ home: tmpdir(), password: async () => 'x', target: () => null, answered: { get: () => false, set: async () => undefined }, post: () => undefined });

    await expect(flow.sync(Browser.Chrome)).resolves.toBeUndefined();
  });
});
