import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { desktopSettingsPath, desktopSettingsText, recentsOf, tauriSettingsPath } from './recents';

const home = () => mkdtempSync(join(tmpdir(), 'feega-recents-'));

const write = (path: string, recents: string[]) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify({ recents: recents.map((dir) => ({ dir, at: 1 })) }));
};

const dirs = (text: string | null) => recentsOf(text).map(({ dir }) => dir);

describe('recent projects of the installed desktop app', () => {
  it('looks in the Tauri app data folder on a Mac', () => {
    expect(tauriSettingsPath('darwin', {}, '/Users/me')).toBe('/Users/me/Library/Application Support/app.feega.desktop/settings.json');
  });
  it('reads the Tauri app recents instead of the old Electron ones', () => {
    const root = home();
    write(tauriSettingsPath('darwin', {}, root), ['/work/tauri']);
    write(desktopSettingsPath('darwin', {}, root), ['/work/electron']);

    expect(dirs(desktopSettingsText('darwin', {}, root))).toEqual(['/work/tauri']);
  });

  it('falls back to the Electron recents when the Tauri app has none', () => {
    const root = home();
    write(tauriSettingsPath('darwin', {}, root), []);
    write(desktopSettingsPath('darwin', {}, root), ['/work/electron']);

    expect(dirs(desktopSettingsText('darwin', {}, root))).toEqual(['/work/electron']);
  });

  it('falls back to the Electron recents when the Tauri app never ran', () => {
    const root = home();
    write(desktopSettingsPath('darwin', {}, root), ['/work/electron']);

    expect(dirs(desktopSettingsText('darwin', {}, root))).toEqual(['/work/electron']);
  });
});
