import { existsSync, mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { desktopSettingsPath } from '../../../inspect/src/host/home/recents';
import { computerChats, hostChats } from './phone-chats';

const tmp = () => realpathSync(mkdtempSync(join(tmpdir(), 'feega-phone-chats-')));

const fill = (dir: string, title: string) => {
  mkdirSync(join(dir, '.feega/chats'), { recursive: true });
  writeFileSync(join(dir, '.feega/chats/index.json'), JSON.stringify({ c1: { id: 'c1', agent: 'claude', slug: null, title, createdAt: 1, updatedAt: 1 } }));

  return dir;
};

const project = (title: string) => fill(tmp(), title);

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

  it('tries a root that cannot be read again by itself until it can, then stops', async () => {
    vi.useFakeTimers();
    try {
      const first = project('First root');
      const second = join(tmp(), 'Second root');
      let tries = 0;
      const away = await hostChats([first, second], first, async (dir) => {
        if (dir !== second) {
          return dir;
        }
        tries += 1;

        return existsSync(dir) ? dir : null;
      });

      expect(titles(away)).toEqual(['Second root']);
      fill(second, 'Back again');
      await vi.advanceTimersByTimeAsync(60_000);
      expect(titles(away)).toEqual(['Back again']);

      const settled = tries;
      await vi.advanceTimersByTimeAsync(180_000);
      expect(tries).toBe(settled);
    } finally {
      vi.useRealTimers();
    }
  });

  it('tells a connected phone when an unreadable root becomes readable', async () => {
    vi.useFakeTimers();
    try {
      const first = project('First root');
      const second = join(tmp(), 'Second root');
      const away = await hostChats([first, second], first, async (dir) => dir);
      const got: any[] = [];
      const phone = { id: 'phone', paired: () => true, hear: (text: string) => void got.push(JSON.parse(text)), tell: () => undefined };
      away.says({ kind: 'ai-list' }, phone);
      away.hears(JSON.stringify({ kind: 'ai-chats', chats: [{ id: 'own' }] }));
      fill(second, 'Back again');

      await vi.advanceTimersByTimeAsync(60_000);

      expect(got.at(-1)).toMatchObject({ kind: 'ai-chats', chats: [{ id: 'own' }, { title: 'Back again' }] });
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps a root in the list while it cannot be resolved', async () => {
    vi.useFakeTimers();
    try {
      const [first, second] = [project('First root'), project('Second root')];
      const away = await hostChats([first, second], first, async (dir) => (dir === second ? null : dir));

      expect(titles(away)).toEqual(['Second root']);
    } finally {
      vi.useRealTimers();
    }
  });
});
