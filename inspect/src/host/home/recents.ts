import { join } from 'node:path';

export type Recent = { dir: string; at: number };

const APP_DIR = 'Feega';
const SETTINGS_FILE = 'settings.json';
export const DESKTOP_SETTINGS_ENV = 'FEEGA_DESKTOP_SETTINGS';

const CONFIG_HOME: Partial<Record<NodeJS.Platform, (env: NodeJS.ProcessEnv, home: string) => string>> = {
  darwin: (_env, home) => join(home, 'Library', 'Application Support'),
  win32: (env, home) => env.APPDATA ?? join(home, 'AppData', 'Roaming')
};

const xdgConfig = (env: NodeJS.ProcessEnv, home: string) => env.XDG_CONFIG_HOME || join(home, '.config');

export const desktopSettingsPath = (platform: NodeJS.Platform, env: NodeJS.ProcessEnv, home: string) => join((CONFIG_HOME[platform] ?? xdgConfig)(env, home), APP_DIR, SETTINGS_FILE);

const asRecent = (entry: string | Recent): Recent => (typeof entry === 'string' ? { dir: entry, at: 0 } : entry);

export function recentsOf(settingsText: string | null): Recent[] {
  try {
    const stored = JSON.parse(settingsText ?? '');

    return ((stored.recents ?? []) as (string | Recent)[]).map(asRecent);
  } catch {
    return [];
  }
}
