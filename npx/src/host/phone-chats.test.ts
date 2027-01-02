import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { LOOK_AGAIN_MS } from '../../../inspect/src/host/phone/elsewhere';
import { desktopSettingsPath } from '../../../inspect/src/host/home/recents';
import { computerChats, hostChats } from './phone-chats';

const tmp = () => realpathSync(mkdtempSync(join(tmpdir(), 'feega-phone-chats-')));

const project = (title: string, id = 'c1') => {
  const dir = tmp();
  mkdirSync(join(dir, '.feega/chats'), { recursive: true });
  writeFileSync(join(dir, '.feega/chats/index.json'), JSON.stringify({ [id]: { id, agent: 'claude', slug: null, title, createdAt: 1, updatedAt: 1 } }));

  return dir;
};

const titles = (away: ReturnType<typeof computerChats>) => JSON.parse(away.hears(JSON.stringify({ kind: 'ai-chats', chats: [] }))!).chats.map((chat: { title: string }) => chat.title);

describe('which chats of other projects a computer gives its phone', () => {
  it('gives the projects the desktop app opened', () => {
    const home = tmp();
    const env = { XDG_CONFIG_HOME: join(home, 'config') };
    const settings = desktopSettingsPath('linux', env, home);
    mkdirSync(dirname(settings), { recursive: true });
    writeFileSync(settings, JSON.stringify({ recents: [{ dir: project('Opened'), at: 1 }] }));

    expect(titles(computerChats(tmp(), { env, platform: 'linux', home }))).toEqual(['Opened']);
  });

  it('gives nothing without the desktop app', () => {
    const home = tmp();

    expect(titles(computerChats(tmp(), { env: {}, platform: 'linux', home }))).toEqual([]);
  });

  it('gives the chats started by the home process with no project', () => {
    const home = tmp();
    const free = join(home, 'Feega');
    mkdirSync(join(free, '.feega/chats'), { recursive: true });
    writeFileSync(join(free, '.feega/chats/index.json'), JSON.stringify({ h1: { id: 'h1', agent: 'claude', slug: null, title: 'Home chat', createdAt: 1, updatedAt: 1, free: true, cwd: free } }));

    expect(titles(computerChats(tmp(), { env: {}, platform: 'linux', home }))).toEqual(['Home chat']);
  });

  it('gives a host every root it was started with, and no other', async () => {
    const [first, second] = [project('First root', 'f1'), project('Second root')];
    const away = await hostChats([first, second, tmp()], first, async (dir) => dir);

    expect(titles(away)).toEqual(['First root', 'Second root']);
  });

  it('gives the phone the rail of the desktop sidebar', () => {
    const home = tmp();
    const env = { XDG_CONFIG_HOME: join(home, 'config') };
    const settings = desktopSettingsPath('linux', env, home);
    mkdirSync(dirname(settings), { recursive: true });
    writeFileSync(settings, JSON.stringify({ recents: [{ dir: project('Opened'), at: 1 }] }));
    const rail = { groups: [{ id: 'g1', name: 'work', chats: ['c1', 'c2'] }], pins: ['g1'] };
    const sidebar = { now: () => ({ rail, states: {} }), changed: () => () => undefined };
    const away = computerChats(tmp(), { env, platform: 'linux', home }, undefined, sidebar);

    expect(JSON.parse(away.hears(JSON.stringify({ kind: 'ai-chats', chats: [] }))!).rail).toEqual(rail);
  });

  it('finds a root that could not be read at the start', async () => {
    vi.useFakeTimers();
    const [first, second] = [project('First root', 'f1'), project('Second root')];
    let plugged = false;
    const away = await hostChats([first, second], first, async (dir) => (dir === first || plugged ? dir : null));
    const relist = vi.fn();
    away.says({ kind: 'ai-list' }, { id: 'phone', paired: () => true, hear: () => undefined, tell: () => undefined, relist });
    expect(titles(away)).toEqual(['First root']);

    plugged = true;
    await vi.advanceTimersByTimeAsync(LOOK_AGAIN_MS);

    expect(relist).toHaveBeenCalledTimes(1);
    expect(titles(away)).toEqual(['First root', 'Second root']);
    vi.useRealTimers();
  });
});
