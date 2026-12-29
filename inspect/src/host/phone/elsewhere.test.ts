import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { stateDirFor } from '../state-dir';
import { desktopProjects, elsewhere } from './elsewhere';

const tmp = () => realpathSync(mkdtempSync(join(tmpdir(), 'feega-elsewhere-')));

const fill = (dir: string, chats: Record<string, string>) => {
  mkdirSync(join(dir, '.feega/chats'), { recursive: true });
  const index = Object.fromEntries(Object.keys(chats).map((id, at) => [id, { id, agent: 'claude', slug: null, title: chats[id], createdAt: at, updatedAt: at + 1 }]));
  writeFileSync(join(dir, '.feega/chats/index.json'), JSON.stringify(index));
  Object.keys(chats).forEach((id) => writeFileSync(join(dir, `.feega/chats/${id}.jsonl`), `${JSON.stringify({ kind: 'user', text: `hi from ${id}` })}\n`));

  return dir;
};

const project = (name: string, chats: Record<string, string>) => fill(join(tmp(), name), chats);

const PNG = Buffer.from('picture');
const HASH = createHash('sha256').update(PNG).digest('hex');

let here: string;
let there: string;
let listed: string[];
let state: string;

const lane = () => elsewhere({ projects: () => listed, current: here, images: () => state });

const listOf = (away = lane()) => JSON.parse(away.hears(JSON.stringify({ kind: 'ai-chats', chats: [{ id: 'own' }] }))!).chats as { id: string; title?: string; cwd?: string; away?: boolean }[];

const phone = (hear: (text: string) => unknown) => ({ id: 'phone', paired: () => true, hear: (text: string) => void hear(text), tell: (message: object) => void hear(JSON.stringify(message)) });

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
    const env = { XDG_CACHE_HOME: tmp() };
    mkdirSync(stateDirFor(there, env), { recursive: true });
    writeFileSync(join(stateDirFor(there, env), 'state.json'), JSON.stringify({ 'feegaInspect.aiChats': [] }));
    vi.stubEnv('XDG_CACHE_HOME', env.XDG_CACHE_HOME);

    expect(listOf()).toHaveLength(1);
    expect(ask({ kind: 'ai-open', chat: row.id, request: 'r' }).said).toMatchObject([{ kind: 'message-refused' }]);
    vi.unstubAllEnvs();
  });

  it('lists them after the current ones, marked away', () => {
    expect(listOf()).toMatchObject([{ id: 'own' }, { title: 'Fix the header', last: 'Fix the header', cwd: there, away: true, running: false }]);
  });

  it('lists a folder that is gone by its name, with no chats', () => {
    rmSync(there, { recursive: true });

    expect(listOf()).toMatchObject([{ id: 'own' }, { title: 'there', last: '', cwd: there, away: true }]);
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

  it('leaves the current project to the current session', () => {
    expect(ask({ kind: 'ai-send', chat: 'own', text: 'go' }).taken).toBe(false);
    expect(ask({ kind: 'ai-image-get', image: { hash: HASH, mimeType: 'image/png' } }).taken).toBe(false);
  });

  it('reads a picture of an away chat', () => {
    mkdirSync(join(state, there.split('/').pop()!), { recursive: true });
    writeFileSync(join(state, there.split('/').pop()!, `${HASH}.png`), PNG);
    const away = elsewhere({ projects: () => listed, current: here, images: (dir) => join(state, dir.split('/').pop()!) });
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
      current: here
    });
    const said: string[] = [];
    const list = JSON.stringify({ kind: 'ai-chats', chats: [] });

    expect(broken.hears(list)).toBe(list);
    expect(broken.hears('not json "ai-chats"')).toBe('not json "ai-chats"');
    expect(broken.says({ kind: 'ai-open', chat: row.id }, phone((text) => said.push(text)))).toBe(true);
    expect(said[0]).toContain('message-refused');
  });

  it('tells a connected phone when an unreadable folder becomes readable', async () => {
    vi.useFakeTimers();
    try {
      const missing = join(tmp(), 'External disk');
      listed = [here, missing];
      const got: any[] = [];
      const phone = { id: 'phone', paired: () => true, hear: (text: string) => void got.push(JSON.parse(text)), tell: () => undefined };
      const away = elsewhere({ projects: () => listed, current: here });
      away.says({ kind: 'ai-list' }, phone);
      away.hears(JSON.stringify({ kind: 'ai-chats', chats: [{ id: 'own' }] }));
      fill(missing, { c1: 'Back again' });

      await vi.advanceTimersByTimeAsync(60_000);

      expect(got.at(-1)).toMatchObject({ kind: 'ai-chats', chats: [{ id: 'own' }, { title: 'Back again' }] });
    } finally {
      vi.useRealTimers();
    }
  });

  it('tries an unreadable folder again by itself and stops when it is back', async () => {
    vi.useFakeTimers();
    try {
      let calls = 0;
      const away = elsewhere({ projects: () => ((calls += 1), listed), current: here });
      expect(listOf(away)).toHaveLength(2);
      rmSync(there, { recursive: true });
      expect(listOf(away)).toHaveLength(2);

      const started = calls;
      await vi.advanceTimersByTimeAsync(60_000);
      expect(calls).toBeGreaterThan(started);

      fill(there, { c1: 'Fix the header' });
      await vi.advanceTimersByTimeAsync(60_000);
      expect(listOf(away)).toHaveLength(2);

      const settled = calls;
      await vi.advanceTimersByTimeAsync(180_000);
      expect(calls).toBe(settled);
    } finally {
      vi.useRealTimers();
    }
  });

  it('sees a change to a list it has already read', () => {
    const away = lane();
    listOf(away);
    const index = join(there, '.feega/chats/index.json');
    writeFileSync(index, JSON.stringify({ c1: { id: 'c1', agent: 'claude', slug: null, title: 'Renamed', createdAt: 1, updatedAt: 9 } }));
    utimesSync(index, new Date(), new Date(Date.now() + 5000));

    expect(listOf(away)[1].title).toBe('Renamed');
  });
});
