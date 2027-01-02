import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export type Recent = { dir: string; at: number };

const APP_DIR = 'Feega';
const TAURI_APP_DIR = 'app.feega.desktop';
const SETTINGS_FILE = 'settings.json';
export const DESKTOP_SETTINGS_ENV = 'FEEGA_DESKTOP_SETTINGS';

const CONFIG_HOME: Partial<Record<NodeJS.Platform, (env: NodeJS.ProcessEnv, home: string) => string>> = {
  darwin: (_env, home) => join(home, 'Library', 'Application Support'),
  win32: (env, home) => env.APPDATA ?? join(home, 'AppData', 'Roaming')
};

const xdgConfig = (env: NodeJS.ProcessEnv, home: string) => env.XDG_CONFIG_HOME || join(home, '.config');

const xdgData = (env: NodeJS.ProcessEnv, home: string) => env.XDG_DATA_HOME || join(home, '.local', 'share');

const configHome = (platform: NodeJS.Platform, env: NodeJS.ProcessEnv, home: string) => (CONFIG_HOME[platform] ?? xdgConfig)(env, home);

const dataHome = (platform: NodeJS.Platform, env: NodeJS.ProcessEnv, home: string) => (CONFIG_HOME[platform] ?? xdgData)(env, home);

export const desktopSettingsPath = (platform: NodeJS.Platform, env: NodeJS.ProcessEnv, home: string) => join(configHome(platform, env, home), APP_DIR, SETTINGS_FILE);

export const tauriSettingsPath = (platform: NodeJS.Platform, env: NodeJS.ProcessEnv, home: string) => join(dataHome(platform, env, home), TAURI_APP_DIR, SETTINGS_FILE);

export const desktopSettingsPaths = (platform: NodeJS.Platform, env: NodeJS.ProcessEnv, home: string): string[] => {
  const configured = env[DESKTOP_SETTINGS_ENV];
  if (configured) {
    return [configured];
  }
  return [tauriSettingsPath(platform, env, home), desktopSettingsPath(platform, env, home)];
};

const readSettings = (path: string): string | null => {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return null;
  }
};

export const desktopSettingsText = (platform: NodeJS.Platform, env: NodeJS.ProcessEnv, home: string): string | null => {
  for (const path of desktopSettingsPaths(platform, env, home)) {
    const text = readSettings(path);
    if (recentsOf(text).length > 0) {
      return text;
    }
  }
  return null;
};

const asRecent = (entry: string | Recent): Recent => (typeof entry === 'string' ? { dir: entry, at: 0 } : entry);

export function recentsOf(settingsText: string | null): Recent[] {
  try {
    const stored = JSON.parse(settingsText ?? '');

    return ((stored.recents ?? []) as (string | Recent)[]).map(asRecent);
  } catch {
    return [];
  }
}

export function selectedOf(settingsText: string | null): string[] {
  try {
    const stored = JSON.parse(settingsText ?? '');
    const folders = stored?.projectFilter?.folders;

    return Array.isArray(folders) ? folders.filter((one: unknown): one is string => typeof one === 'string') : [];
  } catch {
    return [];
  }
}

export const desktopSelected = (platform: NodeJS.Platform = process.platform, env: NodeJS.ProcessEnv = process.env, home: string = homedir()): string[] =>
  env[DESKTOP_SETTINGS_ENV] ? selectedOf(desktopSettingsText(platform, env, home)) : [];
