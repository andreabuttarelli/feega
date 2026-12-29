import { cpSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { editorRecents, mergeRecents } from './editor-recents';

const FIXTURES = fileURLToPath(new URL('./fixtures/editor-recents/', import.meta.url));
const SHOP_USED = 2_000_000_000_000;
const there = (dir: string) => dir !== '/work/gone';

let home = '';

beforeEach(() => (home = mkdtempSync(join(tmpdir(), 'editor-recents-'))));
afterEach(() => rmSync(home, { recursive: true, force: true }));

const userOf = (app: string) => join(home, 'Library', 'Application Support', app, 'User');

function install(app: string, file: 'state.vscdb' | 'storage.json') {
  mkdirSync(join(userOf(app), 'globalStorage'), { recursive: true });
  cpSync(join(FIXTURES, file), join(userOf(app), 'globalStorage', file));
}

function used(app: string, folderUri: string, at: number) {
  const dir = join(userOf(app), 'workspaceStorage', 'abc');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'workspace.json'), JSON.stringify({ folder: folderUri }));
  writeFileSync(join(dir, 'state.vscdb'), '');
  utimesSync(join(dir, 'state.vscdb'), at / 1000, at / 1000);
}

const read = () => editorRecents({ platform: 'darwin', env: {}, home, isFolder: there });

describe('editor recents', () => {
  it('reads local folders from the editor database', () => {
    install('Code', 'state.vscdb');
    used('Code', 'file:///work/shop', SHOP_USED);

    expect(read()).toEqual([
      { dir: '/work/shop', name: 'shop', at: SHOP_USED, from: 'VS Code' },
      { dir: '/work/my site', name: 'my site', at: 0, from: 'VS Code' }
    ]);
  });

  it('reads storage.json when there is no database, from a fork too', () => {
    install('Cursor', 'storage.json');

    expect(read()).toEqual([{ dir: '/work/old', name: 'old', at: 0, from: 'Cursor' }]);
  });

  it('reads Windows folders with their drive', () => {
    const roaming = join(home, 'Roaming');
    const global = join(roaming, 'Code', 'User', 'globalStorage');
    mkdirSync(global, { recursive: true });
    writeFileSync(join(global, 'storage.json'), JSON.stringify({ openedPathsList: { entries: [{ folderUri: 'file:///c%3A/work/my%20shop' }] } }));

    expect(editorRecents({ platform: 'win32', env: { APPDATA: roaming }, home, isFolder: there })).toEqual([{ dir: 'c:\\work\\my shop', name: 'my shop', at: 0, from: 'VS Code' }]);
  });

  it('gives nothing for a missing or broken editor', () => {
    mkdirSync(join(userOf('Code'), 'globalStorage'), { recursive: true });
    writeFileSync(join(userOf('Code'), 'globalStorage', 'state.vscdb'), 'not a database');

    expect(read()).toEqual([]);
  });

  it('merges newest first and keeps one entry per folder', () => {
    const own = [{ dir: '/work/shop', name: 'shop', at: 5, exists: true }, { dir: '/work/mine', name: 'mine', at: 1, exists: true }];
    const theirs = [{ dir: '/work/shop', name: 'shop', at: 9, from: 'VS Code' }, { dir: '/work/other', name: 'other', at: 3, from: 'Cursor' }];

    expect(mergeRecents(own, theirs)).toEqual([
      { dir: '/work/shop', name: 'shop', at: 9, exists: true },
      { dir: '/work/other', name: 'other', at: 3, exists: true, from: 'Cursor' },
      { dir: '/work/mine', name: 'mine', at: 1, exists: true }
    ]);
  });
});
