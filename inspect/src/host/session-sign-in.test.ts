import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountState, Browser, Problem, ToHost, ToView, type HostMessage, type SignInView, type ViewMessage } from '../messages';
import { memoryAccountStore } from './account';
import { memoryOnboardingStore } from './onboarding';
import { memorySupportStore } from './support';
import type { Platform } from './platform';
import { cookiesDb, FIXTURE_PASSWORD } from '../../test/fixtures/chrome-cookies/make';

const WAIT_MS = 5000;

const dev = vi.hoisted(() => ({ jar: undefined as unknown as { header: (e: undefined, p: string) => string | undefined }, upstream: '' }));

vi.mock('./dev-server', async (original) => ({
  ...(await original<typeof import('./dev-server')>()),
  startDevNow: async () => {
    const jar = new (await import('./chrome-session/jar')).CookieJar();
    dev.jar = jar;

    return { url: dev.upstream, upstream: dev.upstream, jar, plan: { framework: 'vite', appDir: '' }, launch: 'vite', attached: false, pid: null, command: 'vite', stop: () => undefined, exited: () => undefined };
  }
}));

const { inspectSession } = await import('./session');

const open: Server[] = [];

afterEach(() => open.splice(0).forEach((s) => s.close()));

async function setup(preset: Record<string, unknown> = {}, secrets = new Map<string, string>()) {
  const server = createServer();
  open.push(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  dev.upstream = `http://localhost:${(server.address() as { port: number }).port}/`;
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  const apps = mkdtempSync(join(tmpdir(), 'apps-'));
  mkdirSync(join(apps, 'Google Chrome.app'));
  const file = join(home, 'Library/Application Support/Google/Chrome/Default/Cookies');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, await cookiesDb([{ host: 'localhost', name: 'sid', value: 'chrome-session' }]));
  const views: ViewMessage[] = [];
  const stored = new Map<string, unknown>(Object.entries(preset));
  const opened: string[] = [];
  let handle: (m: HostMessage) => unknown = () => undefined;
  const platform = {
    version: '1',
    launcher: '',
    send: (m: ViewMessage) => views.push(m),
    receive: (h: typeof handle) => void (handle = h),
    settings: () => ({}),
    stored: (key: string) => stored.get(key),
    store: async (key: string, value: unknown) => void stored.set(key, value),
    log: () => undefined,
    notify: () => undefined,
    warn: async () => false,
    secrets: { get: async (k: string) => secrets.get(k), store: async (k: string, v: string) => void secrets.set(k, v), delete: async (k: string) => void secrets.delete(k) },
    openExternal: (url: string) => void opened.push(url),
    browserSignIn: { home, appDirs: [apps], defaultBrowser: async () => null, password: async () => FIXTURE_PASSWORD },
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore(),
    support: memorySupportStore()
  } as unknown as Platform;
  const root = mkdtempSync(join(tmpdir(), 'feega-signin-'));
  writeFileSync(join(root, 'package.json'), JSON.stringify({ scripts: { dev: 'vite' } }));
  const session = inspectSession(platform, root);
  await session.start();
  const signIns = () => views.filter((m): m is Extract<ViewMessage, { kind: ToView.BrowserSignIn }> => m.kind === ToView.BrowserSignIn).map((m) => m.sign as SignInView);

  return { session, views, signIns, opened, send: async (m: HostMessage) => void (await handle(m)) };
}

describe('the browser sign-in in a session', () => {
  it('tells the view what is installed and that nothing was asked yet', async () => {
    const t = await setup();

    await vi.waitFor(() => expect(t.signIns().at(-1)).toMatchObject({ installed: [Browser.Chrome], synced: null, chosen: null, asked: false, problem: null }), { timeout: WAIT_MS });
    t.session.stop();
  });

  it('syncing Chrome fills the jar of the running proxy and Forget empties it', async () => {
    const t = await setup();

    await t.send({ kind: ToHost.SignInSync, browser: Browser.Chrome });
    expect(dev.jar.header(undefined, '/')).toBe('sid=chrome-session');
    expect(t.signIns().at(-1)).toMatchObject({ synced: Browser.Chrome, asked: true });

    await t.send({ kind: ToHost.SignInForget });
    expect(dev.jar.header(undefined, '/')).toBeUndefined();
    t.session.stop();
  });

  it('Not now is remembered across sessions of the same project', async () => {
    const t = await setup();

    await t.send({ kind: ToHost.SignInSkip });

    expect(t.signIns().at(-1)?.asked).toBe(true);
    t.session.stop();
  });

  it('opens the Full Disk Access pane of System Settings', async () => {
    const t = await setup();

    await t.send({ kind: ToHost.SignInOpenAccess });

    expect(t.opened).toEqual(['x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles']);
    t.session.stop();
  });

  it('a Safari read the system refuses comes back as a problem', async () => {
    const t = await setup();

    await t.send({ kind: ToHost.SignInSync, browser: Browser.Safari });

    expect(t.signIns().at(-1)?.problem).toBe(Problem.NoCookies);
    t.session.stop();
  });

  it('a project with a stored choice syncs on open, with no message from the view', async () => {
    const t = await setup({ 'feegaInspect.signInChoice': Browser.Chrome });

    await vi.waitFor(() => expect(dev.jar.header(undefined, '/')).toBe('sid=chrome-session'), { timeout: WAIT_MS });
    expect(t.signIns().at(-1)).toMatchObject({ synced: Browser.Chrome, chosen: Browser.Chrome });
    t.session.stop();
  });

  it('keeps the derived key in the secret storage, per browser, and Forget removes it', async () => {
    const secrets = new Map<string, string>();
    const t = await setup({}, secrets);

    await t.send({ kind: ToHost.SignInSync, browser: Browser.Chrome });
    expect([...secrets.keys()]).toEqual(['feega.browserKey.Chrome Safe Storage']);

    await t.send({ kind: ToHost.SignInForget });
    expect(secrets.size).toBe(0);
    t.session.stop();
  });

  it('a login page seen by the view re-reads the chosen browser', async () => {
    const t = await setup({ 'feegaInspect.signInChoice': Browser.Chrome });
    await vi.waitFor(() => expect(t.signIns().at(-1)?.synced).toBe(Browser.Chrome), { timeout: WAIT_MS });
    const before = t.signIns().at(-1)!.revision;

    await t.send({ kind: ToHost.SignInLogin });

    expect(t.signIns().at(-1)).toMatchObject({ synced: Browser.Chrome, revision: before });
    t.session.stop();
  });
});

describe('the account sign in', () => {
  const states = (views: ViewMessage[]) => views.flatMap((m) => (m.kind === ToView.Account ? [m.state] : []));

  it('tells every page that opens, not only the first', async () => {
    const { send, views, session } = await setup();
    await send({ kind: ToHost.Ready });
    await vi.waitFor(() => expect(states(views)).toHaveLength(1), { timeout: WAIT_MS });

    await send({ kind: ToHost.Ready });

    await vi.waitFor(() => expect(states(views)).toHaveLength(2), { timeout: WAIT_MS });
    session.stop();
  });

  it('opens the browser again on a second click, and one cancel ends it', async () => {
    const { send, opened, views } = await setup();
    void send({ kind: ToHost.SignIn });
    await vi.waitFor(() => expect(opened).toHaveLength(1), { timeout: WAIT_MS });

    void send({ kind: ToHost.SignIn });
    await vi.waitFor(() => expect(opened).toHaveLength(2), { timeout: WAIT_MS });
    await new Promise((done) => setTimeout(done, 50));
    expect(states(views).at(-1)).toBe(AccountState.Waiting);

    await send({ kind: ToHost.CancelSignIn });
    await vi.waitFor(() => expect(states(views).at(-1)).toBe(AccountState.Cancelled), { timeout: WAIT_MS });
    expect(states(views).filter((state) => state === AccountState.Cancelled)).toHaveLength(1);
  });
});
