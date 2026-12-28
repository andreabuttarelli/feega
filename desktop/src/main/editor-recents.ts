import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, posix, win32 } from 'node:path';
import { fileURLToPath } from 'node:url';
import { desktopSettingsPath } from '../../../inspect/src/host/home/recents';
import { sqliteValue } from './sqlite-value';

export type EditorRecent = { dir: string; name: string; at: number; from: string };

type Ask = { platform: NodeJS.Platform; env: NodeJS.ProcessEnv; home: string; isFolder: (dir: string) => boolean };

type Entry = { folderUri?: string; remoteAuthority?: string };

const EDITORS = [
  { from: 'VS Code', app: 'Code' },
  { from: 'Cursor', app: 'Cursor' },
  { from: 'Windsurf', app: 'Windsurf' }
];

const RECENTS_KEY = 'history.recentlyOpenedPathsList';
const RECENTS_TABLE = 'ItemTable';
const DATABASE = 'state.vscdb';
const LOCAL_SCHEME = 'file:';
const MOST_SHOWN = 12;
const FRESH_MS = 60_000;

const attempt = <T>(read: () => T): T | null => {
  try {
    return read();
  } catch {
    return null;
  }
};

const configHome = ({ platform, env, home }: Ask) => dirname(dirname(desktopSettingsPath(platform, env, home)));

const fromDatabase = (global: string): Entry[] | null => attempt(() => JSON.parse(sqliteValue(readFileSync(join(global, DATABASE)), RECENTS_TABLE, RECENTS_KEY) ?? '').entries);

const fromJson = (global: string): Entry[] | null => attempt(() => JSON.parse(readFileSync(join(global, 'storage.json'), 'utf8')).openedPathsList.entries);

const pathsOf = (platform: NodeJS.Platform) => (platform === 'win32' ? win32 : posix);

const localDir = ({ folderUri, remoteAuthority }: Entry, platform: NodeJS.Platform): string | null => (remoteAuthority || !folderUri?.startsWith(LOCAL_SCHEME) ? null : attempt(() => pathsOf(platform).resolve(fileURLToPath(folderUri, { windows: platform === 'win32' }))));

function lastUsed(user: string, platform: NodeJS.Platform): Map<string, number> {
  const stamps = new Map<string, number>();
  const storage = join(user, 'workspaceStorage');
  for (const id of attempt(() => readdirSync(storage)) ?? []) {
    const workspace = join(storage, id, 'workspace.json');
    const dir = attempt(() => localDir({ folderUri: JSON.parse(readFileSync(workspace, 'utf8')).folder }, platform));
    if (!dir) {
      continue;
    }
    const at = attempt(() => statSync(join(storage, id, DATABASE)).mtimeMs) ?? attempt(() => statSync(workspace).mtimeMs) ?? 0;
    stamps.set(dir, Math.max(at, stamps.get(dir) ?? 0));
  }

  return stamps;
}

function recentsIn(user: string, from: string, { platform, isFolder }: Ask): EditorRecent[] {
  const global = join(user, 'globalStorage');
  const entries = fromDatabase(global) ?? fromJson(global);
  if (!Array.isArray(entries)) {
    return [];
  }
  const dirs = entries.map((entry) => localDir(entry ?? {}, platform)).filter((dir): dir is string => dir !== null && isFolder(dir));
  const stamps = lastUsed(user, platform);

  return dirs.map((dir) => ({ dir, name: pathsOf(platform).basename(dir), at: stamps.get(dir) ?? 0, from }));
}

export const editorRecents = (ask: Ask): EditorRecent[] => EDITORS.flatMap(({ from, app }) => recentsIn(join(configHome(ask), app, 'User'), from, ask));

export function editorSource(ask: Ask, now: () => number = Date.now): () => EditorRecent[] {
  let kept: EditorRecent[] = [];
  let readAt = -Infinity;

  return () => {
    if (now() - readAt >= FRESH_MS) {
      kept = editorRecents(ask);
      readAt = now();
    }

    return kept;
  };
}

type Own = { dir: string; name: string; at: number; exists: boolean };

export function mergeRecents(own: Own[], theirs: EditorRecent[]): (Own & { from?: string })[] {
  const merged = new Map<string, Own & { from?: string }>(own.map(({ dir, name, at, exists }) => [dir, { dir, name, at, exists }]));
  let added = 0;
  for (const recent of [...theirs].sort((a, b) => b.at - a.at)) {
    const known = merged.get(recent.dir);
    if (known) {
      known.at = Math.max(known.at, recent.at);
      continue;
    }
    if (added === MOST_SHOWN) {
      continue;
    }
    added += 1;
    merged.set(recent.dir, { ...recent, exists: true });
  }

  return [...merged.values()].sort((a, b) => b.at - a.at);
}
