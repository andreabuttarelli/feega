import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LAYOUT_ENV, LayoutChoice, SETTINGS_FILE_ENV, SettingKey, settingsOverriddenBy } from '../settings';

const PROJECT_SETTINGS = join('.feega', 'settings.json');

function stored(file: string): unknown {
  try {
    return (JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>)[SettingKey.Layout];
  } catch {
    return undefined;
  }
}

export const layoutFrom = (value: unknown): LayoutChoice => (value === LayoutChoice.Classic ? LayoutChoice.Classic : LayoutChoice.Chat);

export function bootLayout(env: NodeJS.ProcessEnv = process.env, cwd: string = process.cwd()): LayoutChoice {
  const forced = settingsOverriddenBy(env)[SettingKey.Layout];

  return layoutFrom(forced ?? stored(env[SETTINGS_FILE_ENV] || join(cwd, PROJECT_SETTINGS)));
}

export { LAYOUT_ENV };
