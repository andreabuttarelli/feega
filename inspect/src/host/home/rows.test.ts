import { describe, expect, it } from 'vitest';
import { HomeAction } from '../../../../packages/home-ui/src/host';
import { desktopSettingsPath, recentsOf } from './recents';
import { homeRowsOf } from './rows';

describe('the desktop recents file', () => {
  it('lives where electron keeps the desktop settings', () => {
    expect(desktopSettingsPath('darwin', {}, '/Users/me')).toBe('/Users/me/Library/Application Support/Feega/settings.json');
    expect(desktopSettingsPath('linux', {}, '/home/me')).toBe('/home/me/.config/Feega/settings.json');
    expect(desktopSettingsPath('linux', { XDG_CONFIG_HOME: '/cfg' }, '/home/me')).toBe('/cfg/Feega/settings.json');
    expect(desktopSettingsPath('win32', { APPDATA: 'C:\\Users\\me\\AppData\\Roaming' }, 'C:\\Users\\me')).toContain('Feega');
  });

  it('reads recents, old string entries included', () => {
    const text = JSON.stringify({ recents: [{ dir: '/a', at: 5 }, '/b'] });

    expect(recentsOf(text)).toEqual([{ dir: '/a', at: 5 }, { dir: '/b', at: 0 }]);
  });

  it('reads nothing from a missing or broken file', () => {
    expect(recentsOf(null)).toEqual([]);
    expect(recentsOf('{nope')).toEqual([]);
    expect(recentsOf('{}')).toEqual([]);
  });
});

describe('the rows of the browser home', () => {
  const found = (dir: string, at: number) => ({ dir, framework: 'next', at });

  it('lists recents before scanned projects', () => {
    const rows = homeRowsOf([{ dir: '/code/old', at: 1, framework: 'vite' }], [found('/code/new', 99)]);

    expect(rows.map((row) => row.dir)).toEqual(['/code/old', '/code/new']);
  });

  it('lists a project once when it is both recent and scanned', () => {
    const rows = homeRowsOf([{ dir: '/code/app', at: 1, framework: 'vite' }], [found('/code/app', 99)]);

    expect(rows).toHaveLength(1);
    expect(rows[0].framework).toBe('vite');
  });

  it('makes local rows named after the folder', () => {
    const [row] = homeRowsOf([], [found('/code/app-a', 7)]);

    expect(row).toMatchObject({ name: 'app-a', dir: '/code/app-a', at: 7, action: HomeAction.OpenLocal, projectId: null, active: false });
  });
});
