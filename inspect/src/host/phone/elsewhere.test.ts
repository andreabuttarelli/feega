import { identityOf } from '../../../../packages/faces/src';
import type { AwayPhone } from '../peer/away-lines';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { stateDirFor } from '../state-dir';
import type { Sidebar } from '../peer/desk-lines';
import { desktopProjects, elsewhere, LOOK_AGAIN_MS, projectKey, SIDEBAR_RELIST_MS } from './elsewhere';

const tmp = () => realpathSync(mkdtempSync(join(tmpdir(), 'feega-elsewhere-')));

const project = (name: string, chats: Record<string, string>) => {
  const dir = join(tmp(), name);
  mkdirSync(join(dir, '.feega/chats'), { recursive: true });
  const index = Object.fromEntries(Object.keys(chats).map((id, at) => [id, { id, agent: 'claude', slug: null, title: chats[id], createdAt: at, updatedAt: at + 1 }]));
  writeFileSync(join(dir, '.feega/chats/index.json'), JSON.stringify(index));
  Object.keys(chats).forEach((id) => writeFileSync(join(dir, `.feega/chats/${id}.jsonl`), `${JSON.stringify({ kind: 'user', text: `hi from ${id}` })}\n`));

  return dir;
};

const PNG = Buffer.from('picture');
const HASH = createHash('sha256').update(PNG).digest('hex');

let here: string;
let there: string;
let listed: string[];
let state: string;

const lane = () => elsewhere({ projects: () => listed, current: here, images: () => state, home: state });

const listOf = (away = lane()) => JSON.parse(away.hears(JSON.stringify({ kind: 'ai-chats', chats: [{ id: 'own' }] }))!).chats as { id: string; title?: string; cwd?: string; away?: boolean; reachable?: boolean }[];

const phone = (hear: (text: string) => unknown) => ({ id: 'phone', paired: () => true, hear: (text: string) => void hear(text), tell: (message: object) => void hear(JSON.stringify(message)), relist: () => undefined });

const ask = (message: object) => {
  const said: any[] = [];
  const taken = lane().says(message as never, phone((text) => said.push(JSON.parse(text))));

  return { taken, said };
};

beforeEach(() => {
  here = project('here', { own: 'Mine' });
  there = project('there', { c1: 'Fix the header' });
  listed = [here, there];
  state = tmp();
});

describe('chats of the other opened projects', () => {
  it('reads the list the running desktop app keeps, wherever that is', () => {
    const settings = join(tmp(), 'settings.json');
    writeFileSync(settings, JSON.stringify({ recents: [{ dir: there, at: 1 }] }));

    expect(desktopProjects({ FEEGA_DESKTOP_SETTINGS: settings }, 'darwin', tmp())).toEqual([there]);
  });

  it('neither lists nor opens a chat deleted in its project', () => {
    const [, row] = listOf();
    const path = join(there, '.feega/chats/index.json');
    const index = JSON.parse(readFileSync(path, 'utf8'));
    writeFileSync(path, JSON.stringify({ c1: { ...index.c1, deleted: true } }));

    expect(listOf()).toHaveLength(1);
    expect(ask({ kind: 'ai-open', chat: row.id, request: 'r' }).said).toMatchObject([{ kind: 'message-refused' }]);
  });

  it('lists a chat the session of its project does not keep, as the desktop does', () => {
    const env = { XDG_CACHE_HOME: tmp() };
    mkdirSync(stateDirFor(there, env), { recursive: true });
    writeFileSync(join(stateDirFor(there, env), 'state.json'), JSON.stringify({ 'feegaInspect.aiChats': [] }));
    vi.stubEnv('XDG_CACHE_HOME', env.XDG_CACHE_HOME);

    expect(listOf()).toMatchObject([{ id: 'own' }, { title: 'Fix the header' }]);
    vi.unstubAllEnvs();
  });

  it('opens a named chat that has no messages yet', () => {
    rmSync(join(there, '.feega/chats/c1.jsonl'));
    const [, row] = listOf();

    expect(ask({ kind: 'ai-open', chat: row.id, request: 'r' }).said).toMatchObject([{ kind: 'ai-chat', chat: row.id, items: [] }]);
  });

  it('lists the chats of the open project its session does not keep', () => {
    const chats = listOf().filter((chat) => chat.id === 'own' || chat.title === 'Mine');

    expect(chats).toEqual([{ id: 'own' }]);
    const said = JSON.parse(lane().hears(JSON.stringify({ kind: 'ai-chats', chats: [] }))!).chats as { id: string; away?: boolean }[];
    expect(said.find((chat) => chat.id === 'own')).toMatchObject({ title: 'Mine' });
    expect(said.find((chat) => chat.id === 'own')!.away).toBeUndefined();
  });

  it('lists them after the current ones, marked away', () => {
    expect(listOf()).toMatchObject([{ id: 'own' }, { title: 'Fix the header', last: 'Fix the header', cwd: there, away: true, running: false }]);
  });

  it('lists a chat kept in two projects once', () => {
    listed = [here, there, project('copy', { c0: 'Other', c1: 'Fix the header, newer' })];

    expect(listOf().map((row) => row.title)).toEqual([undefined, 'Fix the header, newer', 'Other']);
  });

  it('leaves out the copy of a chat the current project has', () => {
    listed = [here, there, project('copy', { own: 'Mine, older' })];

    expect(listOf().map((row) => row.title)).toEqual([undefined, 'Fix the header']);
  });

  it('skips a listed folder that is gone', () => {
    rmSync(there, { recursive: true });

    expect(listOf()).toHaveLength(1);
  });

  it('reads a chat by the id it issued, without opening the project', () => {
    const [, row] = listOf();

    expect(ask({ kind: 'ai-open', chat: row.id, request: 'r' }).said).toMatchObject([{ kind: 'ai-chat', chat: row.id, request: 'r', items: [{ text: 'hi from c1' }] }]);
  });

  it('takes no path from the phone', () => {
    const [, row] = listOf();
    const [prefix, key] = row.id.split(':');

    for (const chat of [`${prefix}:${key}:../../secret`, `${prefix}:${there}:c1`, `${prefix}:0000000000000000:c1`]) {
      expect(ask({ kind: 'ai-open', chat, request: 'r' }).said).toMatchObject([{ kind: 'message-refused', of: 'ai-open' }]);
    }
  });

  it('does not follow a symlink out of the chats folder', () => {
    const secret = join(tmp(), 'secret.jsonl');
    writeFileSync(secret, `${JSON.stringify({ kind: 'user', text: 'secret' })}\n`);
    const [, row] = listOf();
    rmSync(join(there, '.feega/chats/c1.jsonl'));
    symlinkSync(secret, join(there, '.feega/chats/c1.jsonl'));

    expect(ask({ kind: 'ai-open', chat: row.id, request: 'r' }).said).toMatchObject([{ kind: 'message-refused' }]);
  });

  it('does not list a chats folder that is a symlink', () => {
    const outside = project('outside', { x: 'Not yours' });
    rmSync(join(there, '.feega/chats'), { recursive: true });
    symlinkSync(join(outside, '.feega/chats'), join(there, '.feega/chats'));

    expect(listOf()).toHaveLength(1);
  });

  it('ends access as soon as the project leaves the list', () => {
    const [, row] = listOf();
    listed = [here];

    expect(ask({ kind: 'ai-open', chat: row.id, request: 'r' }).said).toMatchObject([{ kind: 'message-refused' }]);
    expect(listOf()).toHaveLength(1);
  });

  it('is read only, and leaves a message waiting on the phone', () => {
    const [, row] = listOf();

    expect(ask({ kind: 'ai-send', chat: row.id, text: 'go', cid: 'm1' })).toEqual({ taken: true, said: [{ kind: 'phone-held', chat: row.id, cid: 'm1' }] });
    expect(ask({ kind: 'ai-rename', id: row.id }).taken).toBe(true);
  });

  it('keeps the chats it has read while their disk is away', () => {
    const away = lane();
    listOf(away);
    renameSync(there, `${there}-unplugged`);

    expect(listOf(away)).toMatchObject([{ id: 'own' }, { title: 'Fix the header' }]);
  });

  it('asks the list again for a connected phone once a folder can be read', async () => {
    vi.useFakeTimers();
    renameSync(there, `${there}-unplugged`);
    const away = lane();
    const relist = vi.fn();
    const connected = { ...phone(() => undefined), relist };
    away.says({ kind: 'ai-list' }, connected);

    await vi.advanceTimersByTimeAsync(LOOK_AGAIN_MS);
    expect(relist).not.toHaveBeenCalled();

    renameSync(`${there}-unplugged`, there);
    await vi.advanceTimersByTimeAsync(LOOK_AGAIN_MS * 3);
    expect(relist).toHaveBeenCalledTimes(1);

    away.gone(connected);
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
  });

  it('asks nothing for a phone that is no longer paired, and stops looking', async () => {
    vi.useFakeTimers();
    renameSync(there, `${there}-unplugged`);
    const relist = vi.fn();
    lane().says({ kind: 'ai-list' }, { ...phone(() => undefined), paired: () => false, relist });

    renameSync(`${there}-unplugged`, there);
    await vi.advanceTimersByTimeAsync(LOOK_AGAIN_MS);

    expect(relist).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
  });

  it('leaves the current project to the current session', () => {
    expect(ask({ kind: 'ai-send', chat: 'own', text: 'go' }).taken).toBe(false);
    expect(ask({ kind: 'ai-image-get', image: { hash: HASH, mimeType: 'image/png' } }).taken).toBe(false);
  });

  it('reads a picture of an away chat', () => {
    mkdirSync(join(state, there.split('/').pop()!), { recursive: true });
    writeFileSync(join(state, there.split('/').pop()!, `${HASH}.png`), PNG);
    const away = elsewhere({ projects: () => listed, current: here, images: (dir) => join(state, dir.split('/').pop()!), home: state });
    const said: any[] = [];
    const [, row] = listOf();
    away.says({ kind: 'ai-image-get', chat: row.id, image: { hash: HASH, mimeType: 'image/png' } }, phone((text) => said.push(JSON.parse(text))));

    expect(said).toEqual([{ kind: 'ai-image-data', hash: HASH, mimeType: 'image/png', data: PNG.toString('base64') }]);
  });

  it('reads a chat the other project is in the middle of writing', () => {
    const [, row] = listOf();
    writeFileSync(join(there, '.feega/chats/c1.jsonl'), `${JSON.stringify({ kind: 'user', text: 'whole' })}\n{"kind":"agent","te`);

    expect(ask({ kind: 'ai-open', chat: row.id, request: 'r' }).said).toMatchObject([{ items: [{ text: 'whole' }] }]);
  });

  it('answers and passes through whatever happens underneath', () => {
    const [, row] = listOf();
    const broken = elsewhere({
      projects: () => {
        throw new Error('gone');
      },
      current: here,
      home: state
    });
    const said: string[] = [];
    const list = JSON.stringify({ kind: 'ai-chats', chats: [] });

    expect(broken.hears(list)).toBe(list);
    expect(broken.hears('not json "ai-chats"')).toBe('not json "ai-chats"');
    expect(broken.says({ kind: 'ai-open', chat: row.id }, phone((text) => said.push(text)))).toBe(true);
    expect(said[0]).toContain('message-refused');
  });

  it('sees a change to a list it has already read', () => {
    const away = lane();
    listOf(away);
    const index = join(there, '.feega/chats/index.json');
    writeFileSync(index, JSON.stringify({ c1: { id: 'c1', agent: 'claude', slug: null, title: 'Renamed', createdAt: 1, updatedAt: 9 } }));
    utimesSync(index, new Date(), new Date(Date.now() + 5000));

    expect(listOf(away)[1].title).toBe('Renamed');
  });

  it('marks the rows of another project running and waiting from the desktop sidebar', () => {
    let states: Sidebar['states'] = { c1: 'working' };
    const sidebar = { now: () => ({ rail: { groups: [], pins: [] }, states, empty: [], mark: 'm' }), changed: () => () => undefined };
    const away = elsewhere({ projects: () => listed, current: here, images: () => state, sidebar, home: state });

    expect(listOf(away)[1]).toMatchObject({ title: 'Fix the header', running: true, waiting: false });

    states = { c1: 'waiting' };
    expect(listOf(away)[1]).toMatchObject({ running: false, waiting: true });
  });

  it('adds the rail only when the desktop sidebar is known', () => {
    const rail = { groups: [{ id: 'g1', name: 'work', chats: ['c1', 'c2'] }], pins: ['g1'] };
    const sidebar = { now: () => ({ rail, states: {}, empty: [], mark: 'm' }), changed: () => () => undefined };
    const withRail = JSON.parse(elsewhere({ projects: () => listed, current: here, images: () => state, sidebar, home: state }).hears(JSON.stringify({ kind: 'ai-chats', chats: [] }))!);
    const plain = JSON.parse(lane().hears(JSON.stringify({ kind: 'ai-chats', chats: [] }))!);

    expect(withRail.rail).toEqual(rail);
    expect('rail' in plain).toBe(false);
  });

  it('asks every paired phone when the sidebar changes, and listens only while watched', () => {
    vi.useFakeTimers();
    let notify: () => void = () => undefined;
    const sidebar = {
      now: () => ({ rail: { groups: [], pins: [] }, states: {}, empty: [], mark: 'm' }),
      changed: (listener: () => void) => {
        notify = listener;

        return () => {
          notify = () => undefined;
        };
      }
    };
    const away = elsewhere({ projects: () => listed, current: here, images: () => state, sidebar, home: state });
    const relist = vi.fn();
    const connected = { ...phone(() => undefined), relist };
    away.says({ kind: 'ai-list' }, connected);

    notify();
    expect(relist).toHaveBeenCalledTimes(1);

    away.gone(connected);
    notify();
    vi.advanceTimersByTime(SIDEBAR_RELIST_MS * 2);
    expect(relist).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('asks at most once every 300 ms and never loses the last change', () => {
    vi.useFakeTimers();
    let notify: () => void = () => undefined;
    const sidebar = {
      now: () => ({ rail: { groups: [], pins: [] }, states: {}, empty: [], mark: 'm' }),
      changed: (listener: () => void) => {
        notify = listener;

        return () => {
          notify = () => undefined;
        };
      }
    };
    const away = elsewhere({ projects: () => listed, current: here, images: () => state, sidebar, home: state });
    const relist = vi.fn();
    away.says({ kind: 'ai-list' }, { ...phone(() => undefined), relist });

    notify();
    expect(relist).toHaveBeenCalledTimes(1);
    notify();
    notify();
    expect(relist).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(SIDEBAR_RELIST_MS - 1);
    expect(relist).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(relist).toHaveBeenCalledTimes(2);
    notify();
    vi.advanceTimersByTime(SIDEBAR_RELIST_MS);
    expect(relist).toHaveBeenCalledTimes(3);
    vi.useRealTimers();
  });

  it('marks a chat with no project as free with its real folder', () => {
    const index = join(there, '.feega/chats/index.json');
    writeFileSync(index, JSON.stringify({ free1: { id: 'free1', agent: 'claude', slug: null, title: 'No project', createdAt: 1, updatedAt: 2, free: true, cwd: '/home/me/Feega' } }));

    expect(listOf()).toMatchObject([{ id: 'own' }, { title: 'No project', away: true, free: true, cwd: '/home/me/Feega' }]);
  });

  it('lists a chat started by the home process in the free folder', () => {
    const homeDir = tmp();
    const free = join(homeDir, 'Feega');
    mkdirSync(join(free, '.feega/chats'), { recursive: true });
    writeFileSync(join(free, '.feega/chats/index.json'), JSON.stringify({ h1: { id: 'h1', agent: 'claude', slug: null, title: 'Home chat', createdAt: 1, updatedAt: 2, free: true, cwd: free } }));
    const away = elsewhere({ projects: () => listed, current: here, images: () => state, home: homeDir });

    expect(listOf(away).find((row) => row.title === 'Home chat')).toMatchObject({ away: true, free: true, cwd: free });
  });

  it('makes rows for the open empty chats told by the desktop sidebar and hides the closed ones', () => {
    const key = projectKey(there);
    const face = { shape: 'circle', color: '#fff', face: 'classic' };
    const index = join(there, '.feega/chats/index.json');
    writeFileSync(index, JSON.stringify({ e1: { id: 'e1', agent: 'claude', slug: null, title: '', createdAt: 1, updatedAt: 2 }, e2: { id: 'e2', agent: 'claude', slug: null, title: '', createdAt: 1, updatedAt: 3 } }));
    const sidebar = { now: () => ({ rail: { groups: [], pins: [] }, states: {}, empty: [{ chat: 'e1', project: key, agent: 'claude', face }], mark: 'm' }), changed: () => () => undefined };
    const away = elsewhere({ projects: () => listed, current: here, images: () => state, sidebar, home: state });
    const rows = listOf(away);

    expect(rows.find((row) => row.id === `away:${key}:e1`)).toMatchObject({ title: '', last: '', away: true, face });
    expect(rows.some((row) => row.id === `away:${key}:e2`)).toBe(false);
  });

  it('lists an empty chat once after its first message, and opens one not saved yet', () => {
    const key = projectKey(there);
    writeFileSync(join(there, '.feega/chats/index.json'), JSON.stringify({ e1: { id: 'e1', agent: 'claude', slug: null, title: 'Said hi', createdAt: 1, updatedAt: 2 } }));
    const empty = ['e1', 'e9'].map((chat) => ({ chat, project: key, agent: 'claude', face: null }));
    const away = elsewhere({ projects: () => listed, current: here, images: () => state, sidebar: { now: () => ({ rail: { groups: [], pins: [] }, states: {}, empty, mark: 'm' }), changed: () => () => undefined }, home: state });
    const heard: string[] = [];

    expect(listOf(away).filter((row) => row.id === `away:${key}:e1`)).toMatchObject([{ title: 'Said hi' }]);
    away.says({ kind: 'ai-open', chat: `away:${key}:e9`, request: 'r1' }, { paired: () => true, hear: (text: string) => void heard.push(text), tell: () => undefined, relist: () => undefined } as unknown as AwayPhone);
    expect(JSON.parse(heard[0])).toMatchObject({ kind: 'ai-chat', request: 'r1', items: [] });
  });

  it('lists every chat of a project, as the computer does', () => {
    writeFileSync(join(there, '.feega/chats/index.json'), JSON.stringify(Object.fromEntries(Array.from({ length: 45 }, (_, at) => [`m${at}`, { id: `m${at}`, agent: 'claude', slug: null, title: `Chat ${at}`, createdAt: at + 1, updatedAt: at + 1 }]))));
    const away = elsewhere({ projects: () => listed, current: here, images: () => state, home: state });

    expect(listOf(away).filter((row) => row.id.includes(':m'))).toHaveLength(45);
  });

  it('gives each chat of another project the name the computer shows', () => {
    writeFileSync(join(there, '.feega/chats/index.json'), JSON.stringify({ n1: { id: 'n1', agent: 'claude', slug: null, title: 'One', createdAt: 1, updatedAt: 2 }, n2: { id: 'n2', agent: 'claude', slug: null, title: 'Two', createdAt: 2, updatedAt: 3, name: 'Kept' } }));
    const away = elsewhere({ projects: () => listed, current: here, images: () => state, home: state });
    const names = Object.fromEntries(listOf(away).map((row) => [row.title, (row as { name?: string }).name]));

    expect(names).toMatchObject({ One: identityOf([{ id: 'n1', title: 'One', createdAt: 1 }], 'n1')?.name, Two: 'Kept' });
  });

  it('opens an away empty chat with no items', () => {
    const key = projectKey(there);
    const index = join(there, '.feega/chats/index.json');
    writeFileSync(index, JSON.stringify({ e1: { id: 'e1', agent: 'claude', slug: null, title: '', createdAt: 1, updatedAt: 2 } }));

    expect(ask({ kind: 'ai-open', chat: `away:${key}:e1`, request: 'r' }).said).toMatchObject([{ kind: 'ai-chat', chat: `away:${key}:e1`, request: 'r', items: [] }]);
  });

  it('hides the chats the person archived and keeps the ones past the live cap', () => {
    const index = join(there, '.feega/chats/index.json');
    writeFileSync(index, JSON.stringify({
      c1: { id: 'c1', agent: 'claude', slug: null, title: 'Kept', createdAt: 1, updatedAt: 1, archived: true, archiveReason: 'cap' },
      c2: { id: 'c2', agent: 'claude', slug: null, title: 'Hidden', createdAt: 1, updatedAt: 2, archived: true, archiveReason: 'person' }
    }));
    utimesSync(index, new Date(), new Date(Date.now() + 5000));
    const reach = { present: () => true, reach: async () => null };
    const rows = listOf(elsewhere({ projects: () => listed, current: here, images: () => state, reach, home: state }));

    expect(rows.slice(1).map((row) => row.title)).toEqual(['Kept']);
    expect(rows[1]).toMatchObject({ title: 'Kept', reachable: true });
  });
});

describe('the desktop sidebar on an owner device', () => {
  const chatRow = (dir: string, id: string) => ({ project: 't', projectKey: projectKey(dir), projectName: 'p', icon: null, chat: id, title: id, agent: 'claude', slug: null, face: null, updatedAt: 1, state: 'idle' });

  const desktop = () => {
    let listener = () => undefined as void;
    let title = 'one';
    const acted: unknown[] = [];
    const desk = () => ({ projects: [], cloud: [], chats: [chatRow(there, title)], railOpen: false, railWidth: 272, signedIn: true, fullScreen: false, platform: 'darwin', updateReady: false });
    const sidebar = { now: () => ({ rail: { groups: [], pins: [] }, states: {}, empty: [], mark: title, desk: desk() }) as unknown as Sidebar, changed: (next: () => void) => ((listener = next), () => undefined), act: (ask: unknown) => void acted.push(ask) };

    return { sidebar, acted, change: (next: string) => ((title = next), listener()) };
  };

  const device = () => {
    const told: any[] = [];

    return { told, paired: () => true, id: 'ipad', hear: () => undefined, tell: (message: object) => void told.push(message), relist: () => undefined };
  };

  it('is sent when the device watches it, with the project being served', () => {
    const { sidebar } = desktop();
    const ipad = device();

    expect(elsewhere({ projects: () => listed, current: here, home: state, sidebar }).says({ kind: 'desk-watch' }, ipad)).toBe(true);
    expect(ipad.told).toEqual([expect.objectContaining({ kind: 'desk-state', here: projectKey(here) })]);
    expect(ipad.told[0].desk.chats[0].chat).toBe('one');
  });

  it('is sent again at once when the computer changes it, and only then', () => {
    vi.useFakeTimers();
    const computer = desktop();
    const ipad = device();
    const away = elsewhere({ projects: () => listed, current: here, home: state, sidebar: computer.sidebar });
    away.says({ kind: 'desk-watch' }, ipad);

    computer.change('one');
    vi.advanceTimersByTime(SIDEBAR_RELIST_MS);
    expect(ipad.told).toHaveLength(1);

    computer.change('two');
    vi.advanceTimersByTime(SIDEBAR_RELIST_MS);
    expect(ipad.told).toHaveLength(2);

    away.gone(ipad);
    computer.change('three');
    vi.advanceTimersByTime(SIDEBAR_RELIST_MS);
    expect(ipad.told).toHaveLength(2);
    vi.useRealTimers();
  });

  it('hands the computer the sidebar acts and drops the ones that need it', () => {
    const { sidebar, acted } = desktop();
    const away = elsewhere({ projects: () => listed, current: here, home: state, sidebar });

    expect(away.says({ kind: 'desk-act', act: 'chat-rail', key: '{}' }, device())).toBe(true);
    expect(away.says({ kind: 'desk-act', act: 'sign-out' }, device())).toBe(true);
    expect(acted).toEqual([{ act: 'chat-rail', key: '{}' }]);
  });
});
