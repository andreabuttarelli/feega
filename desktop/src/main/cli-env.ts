import { join } from 'node:path';
import { SETTINGS_FILE_ENV, SettingKey } from '../../../inspect/src/settings';
import { DESKTOP_SETTINGS_ENV } from '../../../inspect/src/host/home/recents';
import { AWAKE_HOST_ENV } from '../../../inspect/src/host/awake/line-holder';
import { HEALTH_HOST_ENV } from '../../../inspect/src/host/health-line';
import { SITE_ENV, Site } from '../../../inspect/src/host/peer/site';
import { Editor, SURFACE_ENV } from '../../../inspect/src/host/usage';
import { editorSettings, editorSettingsPath } from './editor-settings';

const STOP_ON_STDIN_END = 'FEEGA_STOP_ON_STDIN_END';
const ON = '1';
const CACHE_DIR = 'editor-data';
const DESKTOP_SETTINGS_FILE = 'settings.json';
export const DICTATION_APP_ENV = 'FEEGA_DICTATION_APP';
const RELAY_URL_ENV = 'FEEGA_RELAY_URL';

export type EnvOptions = { editorPort: number; cloud: boolean; site?: Site };

export function cliEnv(base: NodeJS.ProcessEnv, options: EnvOptions, userData: string, dictationApp?: string): NodeJS.ProcessEnv {
  const { FEEGA_CLOUD: _inherited, [SITE_ENV]: _site, ...rest } = base;
  const relay = editorSettings(editorSettingsPath(userData)).get()[SettingKey.RelayUrl];
  return {
    ...rest,
    ELECTRON_RUN_AS_NODE: ON,
    [STOP_ON_STDIN_END]: ON,
    [AWAKE_HOST_ENV]: ON,
    [HEALTH_HOST_ENV]: ON,
    FORCE_COLOR: '0',
    XDG_CACHE_HOME: join(userData, CACHE_DIR),
    [SETTINGS_FILE_ENV]: editorSettingsPath(userData),
    [DESKTOP_SETTINGS_ENV]: join(userData, DESKTOP_SETTINGS_FILE),
    [SURFACE_ENV]: Editor.Desktop,
    ...(relay ? { [RELAY_URL_ENV]: String(relay) } : {}),
    ...(options.cloud ? { FEEGA_CLOUD: ON } : {}),
    ...(options.site === Site.Later ? { [SITE_ENV]: Site.Later } : {}),
    ...(dictationApp ? { [DICTATION_APP_ENV]: dictationApp } : {})
  };
}
