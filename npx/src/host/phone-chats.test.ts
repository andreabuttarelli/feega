import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { LOOK_AGAIN_MS } from '../../../inspect/src/host/phone/elsewhere';
import { desktopSettingsPath } from '../../../inspect/src/host/home/recents';
import { computerChats, hostChats } from './phone-chats';

const tmp = () => realpathSync(mkdtempSync(join(tmpdir(), 'feega-phone-chats-')));

const project = (title: string) => {
  const dir = tmp();
  mkdirSync(join(dir, '.feega/chats'), { recursive: true });
  writeFileSync(join(dir, '.feega/chats/index.json'), JSON.stringify({ c1: { id: 'c1', agent: 'claude', slug: null, title, createdAt: 1, updatedAt: 1 } }));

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

  it('gives a host every root it was started with, and no other', async () => {
    const [first, second] = [project('First root'), project('Second root')];
    const away = await hostChats([first, second, tmp()], first, async (dir) => dir);

    expect(titles(away)).toEqual(['Second root']);
  });

  it('finds a root that could not be read at the start', async () => {
    vi.useFakeTimers();
    const [first, second] = [project('First root'), project('Second root')];
    let plugged = false;
    const away = await hostChats([first, second], first, async (dir) => (dir === first || plugged ? dir : null));
    const relist = vi.fn();
    away.says({ kind: 'ai-list' }, { id: 'phone', paired: () => true, hear: () => undefined, tell: () => undefined, relist });
    expect(titles(away)).toEqual([]);

    plugged = true;
    await vi.advanceTimersByTimeAsync(LOOK_AGAIN_MS);

    expect(relist).toHaveBeenCalledTimes(1);
    expect(titles(away)).toEqual(['Second root']);
    vi.useRealTimers();
  });
});
