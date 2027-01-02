import { LinkFailure } from '../../../inspect/src/host/peer/computer-link';
import { ChatPlace } from '../../../packages/chat-address/src';
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ComputerOpen } from '../../../desktop/src/main/account-computers';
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
    hear: () => undefined,
    desk: { open: async (dir) => (opened.push(dir), { ok: true }), hear: () => undefined, projects: () => [], spare: () => WINDOW, placeHome: async () => false, placeProject: async () => false, placeFolder: async () => false, placeTake: () => null },
    account,
    cloudProjects: async () => null,
    computers: async () => null,
    openComputer: async () => ({ ok: false, reason: ComputerOpen.Unavailable }),
    startChat: async () => ({ ok: false, failure: LinkFailure.Unreachable }),
    documents: join(root, 'docs'),
    web: webUrl,
    agent: () => null,
    agents: () => ({ agents: [], moreAgents: [] }),
    git: async (args) => void gitRuns.push(args),
    editors: () => [],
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

describe('the chat picked in the sidebar', () => {
  it('goes to the page that asks for chats, not to the one that only asks for notes', async () => {
    let held: string | null = 'one';
    const takeChat = () => {
      const chat = held;
      held = null;
      return chat;
    };
    const home = service({ desk: { open: async () => ({ ok: true }), hear: () => undefined, projects: () => [], spare: () => WINDOW, takeChat } });

    await call(home, 'takeAsks');

    expect(sent.filter((order) => (order as { event?: string }).event === 'open-chat')).toEqual([]);
    sent = [];
    await call(home, 'takeChat');
    expect(sent).toContainEqual(expect.objectContaining({ do: 'reply', value: 'one' }));
  });
});

describe('the recent folders on the home screen', () => {
  it('lists the folders of other editors with where they came from', async () => {
    const home = service({ editors: () => [{ dir: '/work/shop', name: 'shop', at: 7, from: 'VS Code' }] });

    expect((await home.view()).recents).toEqual([{ dir: '/work/shop', name: 'shop', at: 7, exists: true, from: 'VS Code' }]);
  });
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

  it('forgets the account when the editor signs out', async () => {
    const home = service();
    await call(home, 'signIn');
    await new Promise((done) => setTimeout(done, 500));
    rmSync(session());

    await expect.poll(async () => (await home.view()).email, { timeout: 8000 }).toBeNull();
  });

  it('cancels a waiting sign in and signs out from the home screen', async () => {
    const stalled = service({ openBrowser: () => undefined });
    const signing = call(stalled, 'signIn');
    await expect.poll(async () => (await stalled.view()).signingIn).toBe(true);
    stalled.cancelSignIn();
    await signing;
    expect((await stalled.view()).signingIn).toBe(false);

    const home = service();
    await call(home, 'signIn');
    home.signOut();
    await expect.poll(async () => (await home.view()).email).toBeNull();
  });

  it('takes calls from a project window, as every Electron tab may', async () => {
    const home = service();
    await call(home, 'signIn', [], 'project-1');

    expect(existsSync(session())).toBe(true);
  });

  it('takes no call from a window that is not an editor', async () => {
    const home = service();
    await call(home, 'signIn', [], 'launch');

    expect(existsSync(session())).toBe(false);
    expect(sent).toContainEqual(expect.objectContaining({ do: 'reply', error: expect.any(String) }));
  });
});

describe('cloning from the home screen', () => {
  const picking = () => {
    const home = service({ git: async () => Promise.reject(new Error('destination path already exists')) });
    const asked = () => sent.find((order) => (order as { do: string }).do === 'choose') as { id: number; ask: string } | undefined;

    return { home, asked };
  };

  it('asks before cloning what a link names, and opens nothing when git fails', async () => {
    const theirs = join(root, 'docs', 'repo');
    mkdirSync(theirs);
    writeFileSync(join(theirs, 'mine.txt'), 'x');
    const { home, asked } = picking();
    const cloning = home.cloneRepo('owner/repo');

    expect(asked()?.ask).toContain('owner/repo');
    home.picked(asked()!.id, join(root, 'docs'));
    await cloning;

    expect(readdirSync(theirs)).toEqual(['mine.txt']);
    expect(opened).toEqual([]);
    expect(sent).toContainEqual(expect.objectContaining({ do: 'say', why: expect.stringContaining('destination path already exists') }));
  });
});

describe('before a window goes away', () => {
  it('waits for that editor to say its work is saved', async () => {
    const home = service();
    let done = false;
    void home.flush('project-1').then(() => (done = true));

    expect(sent).toContainEqual({ do: 'push', label: 'project-1', event: 'flush', payload: null });
    await call(home, 'flushed', [], 'home-1');
    expect(done).toBe(false);
    await call(home, 'flushed', [], 'project-1');
    await expect.poll(() => done, { timeout: 100 }).toBe(true);
  });

  it('gives up on an editor that never answers', async () => {
    await service().flush('project-1');
  });
});

describe('the cloud rows', () => {
  it('opens the project page of a known repo and the app otherwise', async () => {
    const home = service({ cloudProjects: async () => [{ id: 'p1', name: 'shop', repo: 'acme/shop', presence: [], links: { live: 0, viewers: 0 } }] as never });
    await call(home, 'signIn');
    home.openCloud('p1');
    home.openCloud(null);

    expect(sent.filter((order) => (order as { do: string }).do === 'external').slice(-2)).toEqual([
      { do: 'external', target: `${webUrl}/app/p/acme--shop` },
      { do: 'external', target: `${webUrl}/app` }
    ]);
  });
});

describe('the other computers of the account', () => {
  const ONE = { id: 'other', name: 'Studio Mac', online: true };
  const signedIn = async (over: Partial<HomeDeps> = {}) => {
    const home = service(over);
    await call(home, 'signIn');

    return home;
  };
  const lastReply = () => (sent.filter((order) => (order as { do: string }).do === 'reply').at(-1) as { value?: unknown } | undefined)?.value;

  it('lists them in the background without delaying the home', async () => {
    const pending = Promise.withResolvers<{ id: string; name: string; online: boolean }[] | null>();
    const home = await signedIn({ computers: () => pending.promise });

    expect((await home.view()).computers).toEqual([]);
    pending.resolve([ONE]);
    await expect.poll(() => sent).toContainEqual(expect.objectContaining({ event: 'state', payload: expect.objectContaining({ computers: [ONE] }) }));
  });

  it('opens an online computer in a window of its own', async () => {
    const home = await signedIn({
      computers: async () => [ONE],
      openComputer: async () => ({ ok: true, url: `${webUrl}/mobile/enter?code=c1`, editorOrigin: 'https://other.feega.cloud' })
    });
    await expect.poll(async () => (await home.view()).computers).toEqual([ONE]);

    await call(home, 'openComputer', ['other']);
    expect(lastReply()).toEqual({ ok: true });
    expect(sent).toContainEqual({ do: 'remote', label: 'remote-other', url: `${webUrl}/mobile/enter?code=c1`, editor: 'https://other.feega.cloud', web: webUrl });
  });

  it('stays home with what to do for an offline computer', async () => {
    let asked = 0;
    const home = await signedIn({
      computers: async () => [{ ...ONE, online: false }],
      openComputer: async () => {
        asked += 1;
        return { ok: true, url: '', editorOrigin: '' };
      }
    });
    await expect.poll(async () => (await home.view()).computers).toEqual([{ ...ONE, online: false }]);

    await call(home, 'openComputer', ['other']);
    expect(lastReply()).toEqual({ ok: false, reason: 'On that computer, open the project and click the phone icon.' });
    expect(asked).toBe(0);
    expect(sent.some((order) => (order as { do: string }).do === 'remote')).toBe(false);
  });

  it('opens two projects of one computer in windows of their own', async () => {
    const asked: [string, string | undefined][] = [];
    const projects = [
      { key: '0123456789abcdef', name: 'Shop', open: true },
      { key: 'fedcba9876543210', name: 'Blog', open: false }
    ];
    const home = await signedIn({
      computers: async () => [{ ...ONE, projects }],
      openComputer: async (id, project) => {
        asked.push([id, project]);
        return { ok: true, url: `${webUrl}/mobile/enter?code=c1`, editorOrigin: 'https://other.feega.cloud' };
      }
    });
    await expect.poll(async () => (await home.view()).computers).toHaveLength(1);

    await call(home, 'openComputer', ['other', projects[0].key]);
    await call(home, 'openComputer', ['other', projects[1].key]);

    expect(asked).toEqual([
      ['other', projects[0].key],
      ['other', projects[1].key]
    ]);
    const labels = sent.filter((order) => (order as { do: string }).do === 'remote').map((order) => (order as { label: string }).label);
    expect(labels).toHaveLength(2);
    expect(new Set(labels).size).toBe(2);
  });

  it('says what to do when the other computer refuses, and retries when it does not answer', async () => {
    let attempts = 0;
    const home = await signedIn({
      computers: async () => [ONE],
      openComputer: async () => (++attempts === 1 ? { ok: false, reason: ComputerOpen.Unavailable } : attempts === 2 ? { ok: false, reason: ComputerOpen.Refused } : { ok: true, url: `${webUrl}/mobile/enter?code=c2`, editorOrigin: 'https://other.feega.cloud' })
    });
    await expect.poll(async () => (await home.view()).computers).toEqual([ONE]);

    await call(home, 'openComputer', ['other']);
    expect(lastReply()).toEqual({ ok: false, reason: 'That computer did not answer. Try again.' });
    await call(home, 'openComputer', ['other']);
    expect(lastReply()).toEqual({ ok: false, reason: 'On that computer, open the project and click the phone icon.' });
    await call(home, 'openComputer', ['other']);
    expect(lastReply()).toEqual({ ok: true });
    expect(sent).toContainEqual(expect.objectContaining({ do: 'remote', label: 'remote-other' }));
  });
});

describe('a first message for another computer', () => {
  const ONE = { id: 'other', name: 'Studio Mac', online: true };
  const ASK = { computer: 'other', project: '0123456789abcdef', text: 'fix it', images: [], agent: 'claude' };
  const LINK = { ok: true as const, url: 'https://abcdefghij.sessions.test/enter', editorOrigin: 'https://abcdefghij.sessions.test' };
  const STARTED = { ok: true as const, chat: 'c9', address: { place: ChatPlace.Computer as const, computer: 'other', project: ASK.project, chat: 'c9' } };

  const signedIn = async (over: Partial<HomeDeps>) => {
    const home = service({ computers: async () => [ONE], openComputer: async () => LINK, ...over });
    await call(home, 'signIn');

    return home;
  };
  const lastReply = () => (sent.filter((order) => (order as { do: string }).do === 'reply').at(-1) as { value?: unknown } | undefined)?.value;
  const windows = () => sent.filter((order) => (order as { do: string }).do === 'remote');

  it('answers the picker with the computers of the account', async () => {
    const home = await signedIn({});

    await call(home, 'placeComputers');

    expect(lastReply()).toEqual([ONE]);
  });

  it('starts the chat there and opens it as a tab, not a window', async () => {
    const asked: unknown[] = [];
    const home = await signedIn({ startChat: async (ask) => (asked.push(ask), expect(windows()).toEqual([]), STARTED) });

    await call(home, 'placeSend', [ASK]);

    expect(lastReply()).toEqual({ ok: true });
    expect(asked).toEqual([ASK]);
    expect(windows()).toEqual([]);
    expect(sent).toContainEqual({ do: 'push', label: WINDOW, event: 'open-chat', payload: 'far:other:c9' });
  });

  it('opens no second window when the chat can be started there', async () => {
    let started = 0;
    const home = await signedIn({ openComputer: async () => ({ ok: false, reason: ComputerOpen.Refused }), startChat: async () => ((started += 1), STARTED) });

    await call(home, 'placeSend', [ASK]);

    expect(lastReply()).toEqual({ ok: true });
    expect(started).toBe(1);
    expect(windows()).toEqual([]);
  });

  it.each([
    [LinkFailure.Unreachable, 'That computer did not answer. Try again.'],
    [LinkFailure.Refused, 'That computer did not accept this one. On it, click the phone icon, then try again.'],
    [LinkFailure.NoAgent, 'Install Claude Code, Codex or OpenCode on that computer.'],
    [LinkFailure.TooBig, 'This message is too big to send there. Remove a picture or some text.']
  ])('says what stopped it: %s', async (failure, reason) => {
    const home = await signedIn({ startChat: async () => ({ ok: false, failure }) });

    await call(home, 'placeSend', [ASK]);

    expect(lastReply()).toEqual({ ok: false, reason });
    expect(windows()).toEqual([]);
  });

  it('never starts on a computer that is not one of the account', async () => {
    let started = 0;
    const home = await signedIn({ startChat: async () => ((started += 1), STARTED) });

    await call(home, 'placeSend', [{ ...ASK, computer: 'someone-else' }]);

    expect(lastReply()).toMatchObject({ ok: false });
    expect(started).toBe(0);
  });
});

describe.skipIf(process.platform === 'win32')('a recent folder that does not answer', () => {
  it('shows the home screen at once, and again when the folder answers', async () => {
    const shop = join(root, 'shop');
    const config = join(shop, '.git', 'config');
    mkdirSync(join(shop, '.git'), { recursive: true });
    execFileSync('mkfifo', [config]);
    settingsStore(join(root, 'data')).visit(shop);
    const home = service();

    const view = await home.view();
    expect(view.recents).toEqual([expect.objectContaining({ dir: shop })]);

    expect(sent).toEqual([]);

    appendFileSync(config, '[remote "origin"]\n\turl = https://github.com/acme/shop.git\n');
    await expect.poll(() => sent).toContainEqual(expect.objectContaining({ event: 'state' }));
    appendFileSync(config, '\n');
  });
});
