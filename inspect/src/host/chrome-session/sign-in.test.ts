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
import { keyFromPassword } from './cookies';
import type { KeyCache } from './read';
import { Skipped, signIn, type Choice } from './sign-in';

const open: Array<{ close: () => void }> = [];

const memoryKeys = (): KeyCache => {
  const held = new Map<string, string>();

  return { get: async (service) => held.get(service) ?? null, set: async (service, key) => void held.set(service, key), drop: async (service) => void held.delete(service) };
};

afterEach(() => open.splice(0).forEach((s) => s.close()));

const sessionApp = () => createServer((req, res) => ((req.headers.cookie ?? '').includes('sid=chrome-session') ? res.writeHead(200).end('dashboard') : res.writeHead(401).end('sign in')));

const CHROME_COOKIES = 'Application Support/Google/Chrome/Default/Cookies';

function write(home: string, path: string, bytes: Uint8Array) {
  const file = join(home, 'Library', path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, bytes);
}

const chromeDb = (value = 'chrome-session') => cookiesDb([{ host: 'localhost', name: 'sid', value }, { host: 'example.com', name: 'bank', value: 'x' }]);

async function world(start: { choice?: Choice | null; preferred?: Browser | null } = {}) {
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  const apps = mkdtempSync(join(tmpdir(), 'apps-'));
  ['Safari', 'Google Chrome', 'Arc', 'Firefox', 'Brave Browser'].forEach((name) => mkdirSync(join(apps, `${name}.app`)));
  const app = sessionApp();
  open.push(app);
  const upstream = await listen(app);
  const state = { choice: start.choice ?? (null as Choice | null), asked: [] as string[], views: [] as SignInView[], signed: [] as Browser[], held: new Map<string, string>(), keyLog: [] as string[] };
  const keys: KeyCache = {
    get: async (service) => state.held.get(service) ?? null,
    set: async (service, key) => void (state.held.set(service, key), state.keyLog.push(`set ${service}`)),
    drop: async (service) => void (state.held.delete(service), state.keyLog.push(`drop ${service}`))
  };

  async function reopen() {
    const proxy = await devProxy(upstream, tmpdir());
    open.push(proxy);
    const flow = signIn({
      home,
      appDirs: [apps],
      defaultBrowser: async () => start.preferred ?? null,
      password: async (service) => (state.asked.push(service), FIXTURE_PASSWORD),
      keys,
      icons: async (browsers) => Object.fromEntries(browsers.map((b) => [b, `icon:${b}`])),
      target: () => ({ jar: proxy.jar, upstream: `http://localhost:${new URL(proxy.url).port}/` }),
      choice: { get: () => state.choice, set: async (value) => void (state.choice = value) },
      post: (view) => state.views.push(view),
      onsigned: (browser) => void state.signed.push(browser)
    });
    const status = async () => (await fetch(`${new URL(proxy.url).origin}/`)).status;

    return { flow, proxy, status };
  }

  return { home, state, reopen, ...(await reopen()) };
}

describe('signIn with the sign-in of a browser', () => {
  it('reports a signed-in preview once per new session, not on every resync', async () => {
    const { home, flow, state } = await world();
    write(home, CHROME_COOKIES, await chromeDb());

    await flow.sync(Browser.Chrome);
    await flow.sync(Browser.Chrome);

    expect(state.signed).toEqual([Browser.Chrome]);
  });

  it('the preview gets 200 after Chrome is synced and 401 again after Forget', async () => {
    const { home, flow, status, state } = await world();
    write(home, CHROME_COOKIES, await chromeDb());

    expect(await status()).toBe(401);
    await flow.sync(Browser.Chrome);
    expect(await status()).toBe(200);
    await flow.forget();

    expect(await status()).toBe(401);
    expect(state.asked).toEqual(['Chrome Safe Storage']);
  });

  it('syncs Safari the same way', async () => {
    const { home, flow, status } = await world();
    write(home, 'Containers/com.apple.Safari/Data/Library/Cookies/Cookies.binarycookies', binaryCookies([[{ host: 'localhost', name: 'sid', value: 'chrome-session' }]]));

    await flow.sync(Browser.Safari);

    expect(await status()).toBe(200);
  });

  it('shares only name, value and path with the proxy, and nothing of other hosts', async () => {
    const { home, flow, proxy } = await world();
    write(home, CHROME_COOKIES, await chromeDb());

    await flow.sync(Browser.Chrome);

    expect(proxy.jar.header(undefined, '/')).toBe('sid=chrome-session');
  });

  it('reports what is installed, nothing synced and no choice yet', async () => {
    const { home, flow } = await world();
    write(home, 'Application Support/Arc/User Data/Default/Cookies', await cookiesDb([]));

    expect(await flow.view()).toMatchObject({ installed: [Browser.Safari, Browser.Arc], synced: null, chosen: null, asked: false, problem: null, tried: null });
  });

  it('sends an icon for every installed browser', async () => {
    const { flow } = await world();

    expect((await flow.view()).icons).toEqual({ safari: 'icon:safari' });
  });

  it('computes the icons once', async () => {
    const { flow } = await world();

    expect((await flow.view()).icons).toBe((await flow.view()).icons);
  });

  it('lists the system default browser first, the others in table order', async () => {
    const { home, flow } = await world({ preferred: Browser.Arc });
    write(home, CHROME_COOKIES, await cookiesDb([]));
    write(home, 'Application Support/Arc/User Data/Default/Cookies', await cookiesDb([]));
    write(home, 'Application Support/BraveSoftware/Brave-Browser/Default/Cookies', await cookiesDb([]));

    expect((await flow.view()).installed).toEqual([Browser.Arc, Browser.Chrome, Browser.Safari, Browser.Brave]);
    expect((await flow.view()).defaultBrowser).toBe(Browser.Arc);
  });

  it('uses the table order when the default browser is not installed', async () => {
    const { home, flow } = await world({ preferred: Browser.Opera });
    write(home, CHROME_COOKIES, await cookiesDb([]));

    expect((await flow.view()).installed).toEqual([Browser.Chrome, Browser.Safari]);
    expect((await flow.view()).defaultBrowser).toBeNull();
  });

  it('stores the choice once the browser is picked', async () => {
    const { home, flow, state } = await world();
    write(home, CHROME_COOKIES, await chromeDb());

    await flow.sync(Browser.Chrome);

    expect(state.choice).toBe(Browser.Chrome);
    expect(state.views.at(-1)).toMatchObject({ synced: Browser.Chrome, chosen: Browser.Chrome, asked: true, problem: null });
  });

  it('keeps the choice and says where to sign in when the browser has no cookie for the app', async () => {
    const { home, flow, state } = await world();
    write(home, CHROME_COOKIES, await cookiesDb([{ host: 'example.com', name: 'bank', value: 'x' }]));

    await flow.sync(Browser.Chrome);

    expect(state.views.at(-1)).toMatchObject({ synced: null, chosen: Browser.Chrome, problem: Problem.NoneForApp, tried: { browser: Browser.Chrome, origin: expect.stringMatching(/^http:\/\/localhost:\d+$/) } });
  });

  it('names the problem and stores no choice-less answer when Safari has no cookie file', async () => {
    const { flow, state } = await world();

    await flow.sync(Browser.Safari);

    expect(state.views.at(-1)).toMatchObject({ synced: null, problem: Problem.NoCookies });
  });

  it('Not now is remembered', async () => {
    const { flow, state } = await world();

    await flow.skip();

    expect(state.choice).toBe(Skipped.Skipped);
    expect(state.views.at(-1)).toMatchObject({ asked: true, chosen: null });
  });

  it('a skipped project is not synced on reopen', async () => {
    const { reopen, state } = await world({ choice: Skipped.Skipped });
    const again = await reopen();

    await again.flow.attach();

    expect(state.asked).toEqual([]);
    expect(again.proxy.jar.size).toBe(0);
  });
});

describe('a choice that stays', () => {
  it('reopening the project syncs the chosen browser without a dialog or a click', async () => {
    const { home, state, reopen } = await world({ choice: Browser.Chrome });
    write(home, CHROME_COOKIES, await chromeDb());
    const again = await reopen();

    await again.flow.attach();

    expect(await again.status()).toBe(200);
    expect(state.views.at(-1)).toMatchObject({ synced: Browser.Chrome, asked: true, problem: null });
  });

  it('a restarted dev server gets the cookies re-read from the browser, not kept from before', async () => {
    const { home, flow, proxy, reopen } = await world();
    write(home, CHROME_COOKIES, await chromeDb());
    await flow.sync(Browser.Chrome);
    write(home, CHROME_COOKIES, await chromeDb('chrome-session'));
    const restarted = await reopen();

    await restarted.flow.attach();

    expect(proxy.jar.size).toBeGreaterThan(0);
    expect(restarted.proxy.jar.header(undefined, '/')).toBe('sid=chrome-session');
  });

  it('does not ask again while the jar still holds the cookies', async () => {
    const { home, flow, state } = await world();
    write(home, CHROME_COOKIES, await chromeDb());
    await flow.sync(Browser.Chrome);
    const reads = state.asked.length + state.keyLog.length;

    await flow.attach();

    expect(state.asked.length + state.keyLog.length).toBe(reads);
  });

  it('later reads use the cached key and skip the Keychain', async () => {
    const { home, state, reopen } = await world({ choice: Browser.Chrome });
    write(home, CHROME_COOKIES, await chromeDb());
    await (await reopen()).flow.attach();
    state.asked.length = 0;

    await (await reopen()).flow.attach();

    expect(state.asked).toEqual([]);
    expect(state.held.get('Chrome Safe Storage')).toBe(keyFromPassword(FIXTURE_PASSWORD).toString('hex'));
  });

  it('a stale cached key sends the read back to the Keychain', async () => {
    const { home, state, reopen } = await world({ choice: Browser.Chrome });
    write(home, CHROME_COOKIES, await chromeDb());
    state.held.set('Chrome Safe Storage', keyFromPassword('old').toString('hex'));
    const again = await reopen();

    await again.flow.attach();

    expect(state.asked).toEqual(['Chrome Safe Storage']);
    expect(await again.status()).toBe(200);
  });

  it('an expired session is re-read when a login page shows up, and the page reloads only if the cookies changed', async () => {
    const { home, flow, state } = await world();
    write(home, CHROME_COOKIES, await chromeDb('chrome-session'));
    await flow.sync(Browser.Chrome);
    const before = state.views.at(-1)!.revision;

    await flow.loginSeen();
    expect(state.views.at(-1)!.revision).toBe(before);

    write(home, CHROME_COOKIES, await chromeDb('renewed'));
    await flow.loginSeen();

    expect(state.views.at(-1)!.revision).toBe(before + 1);
    expect(state.views.at(-1)).toMatchObject({ synced: Browser.Chrome, problem: null });
  });

  it('when the browser has no session left, the jar is emptied and the dialog is asked for', async () => {
    const { home, flow, proxy, state } = await world();
    write(home, CHROME_COOKIES, await chromeDb());
    await flow.sync(Browser.Chrome);
    write(home, CHROME_COOKIES, await cookiesDb([]));

    await flow.loginSeen();

    expect(proxy.jar.size).toBe(0);
    expect(state.views.at(-1)).toMatchObject({ synced: null, chosen: Browser.Chrome, problem: Problem.NoneForApp, login: true });
  });

  it('a login page without a chosen browser reads nothing', async () => {
    const { home, flow, state } = await world();
    write(home, CHROME_COOKIES, await chromeDb());

    await flow.loginSeen();

    expect(state.asked).toEqual([]);
    expect(state.views.at(-1)).toMatchObject({ login: true, asked: false });
  });

  it('Forget clears the choice, the jar and the cached key', async () => {
    const { home, flow, proxy, state } = await world();
    write(home, CHROME_COOKIES, await chromeDb());
    await flow.sync(Browser.Chrome);

    await flow.forget();

    expect(state.choice).toBeNull();
    expect(proxy.jar.size).toBe(0);
    expect(state.held.size).toBe(0);
    expect(state.views.at(-1)).toMatchObject({ synced: null, chosen: null, asked: false });
  });

  it('does nothing without a running app', async () => {
    const flow = signIn({ home: tmpdir(), appDirs: [], password: async () => 'x', target: () => null, choice: { get: () => null, set: async () => undefined }, post: () => undefined });

    await expect(flow.sync(Browser.Chrome)).resolves.toBeUndefined();
  });
});

describe('signIn never leaves a click without an answer', () => {
  const SLOW_MS = 30;

  function bare(over: Partial<Parameters<typeof signIn>[0]> = {}) {
    const home = mkdtempSync(join(tmpdir(), 'home-'));
    const apps = mkdtempSync(join(tmpdir(), 'apps-'));
    mkdirSync(join(apps, 'Google Chrome.app'));
    write(home, CHROME_COOKIES, Buffer.alloc(0));
    const views: SignInView[] = [];
    let choice: Choice | null = null;
    const flow = signIn({
      home,
      appDirs: [apps],
      password: async () => FIXTURE_PASSWORD,
      keys: memoryKeys(),
      target: () => null,
      choice: { get: () => choice, set: async (value) => void (choice = value) },
      post: (view) => views.push(view),
      readTimeoutMs: SLOW_MS,
      ...over
    });

    return { flow, views, home };
  }

  it('says to start the app when there is nothing to sign in to', async () => {
    const { flow, views } = bare();

    await flow.sync(Browser.Chrome);

    expect(views.at(-1)).toMatchObject({ problem: Problem.NoApp, chosen: Browser.Chrome, busy: null });
  });

  it('turns a read that throws into a problem', async () => {
    const jarTarget = await devProxy(await listen(sessionApp()), tmpdir());
    open.push(jarTarget);
    const views: SignInView[] = [];
    const { flow, home } = bare({ target: () => ({ jar: jarTarget.jar, upstream: 'http://localhost:1/' }), post: (view) => {
        views.push(view);
        if (views.length === 1) {
          throw new Error('boom');
        }
      }
    });
    write(home, CHROME_COOKIES, await chromeDb());

    await flow.sync(Browser.Chrome);

    expect(views.at(-1)).toMatchObject({ problem: Problem.Failed, busy: null });
  });

  it('shows the row busy while it reads', async () => {
    const jarTarget = await devProxy(await listen(sessionApp()), tmpdir());
    open.push(jarTarget);
    const { flow, views, home } = bare({ target: () => ({ jar: jarTarget.jar, upstream: 'http://localhost:1/' }) });
    write(home, CHROME_COOKIES, await chromeDb());

    await flow.sync(Browser.Chrome);

    expect(views.map((v) => v.busy)).toEqual([Browser.Chrome, null]);
  });

  it('explains a Keychain prompt that nobody answers, and lets the next click retry', async () => {
    const jarTarget = await devProxy(await listen(sessionApp()), tmpdir());
    open.push(jarTarget);
    let answer = false;
    const { flow, views, home } = bare({
      target: () => ({ jar: jarTarget.jar, upstream: 'http://localhost:1/' }),
      password: () => (answer ? Promise.resolve(FIXTURE_PASSWORD) : new Promise(() => undefined))
    });
    write(home, CHROME_COOKIES, await chromeDb());

    await flow.sync(Browser.Chrome);
    expect(views.at(-1)).toMatchObject({ problem: Problem.KeychainSlow, busy: null });

    answer = true;
    await flow.sync(Browser.Chrome);
    expect(views.at(-1)).toMatchObject({ problem: null, synced: Browser.Chrome, busy: null });
  });
});

describe('pages that bounce to the login', () => {
  it('lists them until the next sync, never the login page itself', async () => {
    const { home, reopen, state } = await world({ choice: Browser.Chrome });
    write(home, CHROME_COOKIES, await chromeDb());
    const { flow } = await reopen();

    await flow.attach();
    await flow.loginSeen('/login');
    await flow.loginSeen('/dashboard');

    expect(state.views.at(-1)?.bounced).toEqual(['/dashboard']);

    await flow.sync(Browser.Chrome);

    expect(state.views.at(-1)?.bounced).toEqual([]);
  });
});
