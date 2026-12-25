import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { sharedAccount } from '../../../desktop/src/main/account-session';
import { settingsStore } from '../../../desktop/src/main/store';
import { cliSessionPath } from '../../../inspect/src/host/account';
import { homeService, type HomeDeps } from './screen';

const WINDOW = 'home-1';
const REFRESH = 'refresh-secret';
const ACCESS = `h.${Buffer.from(JSON.stringify({ sub: 'u1', email: 'ada@feega.app' })).toString('base64url')}.s`;

let root: string;
let web: Server;
let webUrl: string;
let sent: unknown[];
let gitRuns: string[][];
let opened: string[];

const approve = async (url: string) => {
  const asked = new URL(url);
  await fetch(`http://127.0.0.1:${asked.searchParams.get('cli_port')}/callback?code=one&state=${asked.searchParams.get('cli_state')}`);
};

const service = (over: Partial<HomeDeps> & { openBrowser?: (url: string) => unknown } = {}) => {
  const { openBrowser = approve, ...deps } = over;
  const account = sharedAccount(join(root, 'data'), { appUrl: webUrl, openBrowser, decrypt: () => '' }, root);

  return homeService({
    store: settingsStore(join(root, 'data')),
    desk: { open: async (dir) => (opened.push(dir), { ok: true }), hear: () => undefined, projects: () => [], spare: () => WINDOW },
    account,
    cloudProjects: async () => null,
    documents: join(root, 'docs'),
    studios: 'https://studios.invalid',
    agents: () => ({ agents: [], moreAgents: [] }),
    git: async (args) => void gitRuns.push(args),
    send: (order) => void sent.push(order),
    arrival: async () => ({ dir: '', name: '', work: null, first: null, stage: null }),
    channels: {},
    ...deps
  });
};

const call = (home: ReturnType<typeof service>, method: string, args: unknown[] = [], label = WINDOW) => home.call({ label, id: 1, method, args });

const session = () => cliSessionPath(root);

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'feega-home-'));
  mkdirSync(join(root, 'docs'));
  sent = [];
  gitRuns = [];
  opened = [];
  web = createServer((_request, response) => {
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ access_token: ACCESS, refresh_token: REFRESH, expires_at: Math.floor(Date.now() / 1000) + 3600 }));
  });
  await new Promise<void>((done) => web.listen(0, '127.0.0.1', done));
  webUrl = `http://127.0.0.1:${(web.address() as { port: number }).port}`;
});

afterEach(() => {
  web.close();
  rmSync(root, { recursive: true, force: true });
});

describe('the account on the home screen', () => {
  it('signs in through the browser, keeps the token private and tells no page', async () => {
    const home = service();
    await call(home, 'signIn');

    expect(statSync(session()).mode & 0o777).toBe(0o600);
    expect(readFileSync(session(), 'utf8')).toContain(REFRESH);
    expect((await home.view()).email).toBe('ada@feega.app');
    expect(JSON.stringify(sent)).not.toContain(REFRESH);
    expect(JSON.stringify(sent)).not.toContain(ACCESS);
  });

  it('writes nothing when the sign-in is cancelled', async () => {
    let asked = () => undefined as void;
    const browser = new Promise<void>((done) => (asked = done));
    const home = service({ openBrowser: () => asked() });
    const signing = call(home, 'signIn');
    await browser;
    await call(home, 'cancelSignIn');
    await signing;

    expect(existsSync(session())).toBe(false);
  });

  it('removes the token on sign out', async () => {
    const home = service();
    await call(home, 'signIn');
    await call(home, 'signOut');

    expect(existsSync(session())).toBe(false);
  });

  it('takes no call but the queued asks from a project window', async () => {
    const home = service();
    await call(home, 'signIn');
    await call(home, 'signOut', [], 'project-1');

    expect(existsSync(session())).toBe(true);
    expect(sent).toContainEqual(expect.objectContaining({ do: 'reply', error: expect.any(String) }));
  });
});

describe('cloning from the home screen', () => {
  it('opens a folder that is already there without touching it', async () => {
    const kept = join(root, 'docs', 'repo');
    mkdirSync(kept);
    writeFileSync(join(kept, 'mine.txt'), 'x');
    await call(service(), 'clone', ['https://github.com/owner/repo']);

    expect(gitRuns).toEqual([]);
    expect(readdirSync(kept)).toEqual(['mine.txt']);
    expect(opened).toEqual([kept]);
  });

  it('removes nothing and opens nothing when git fails', async () => {
    writeFileSync(join(root, 'docs', 'mine.txt'), 'x');
    const home = service({ git: async () => Promise.reject(new Error('no such repository')) });
    await call(home, 'clone', ['https://github.com/owner/repo']);

    expect(readdirSync(join(root, 'docs'))).toEqual(['mine.txt']);
    expect(opened).toEqual([]);
  });
});
