import { join } from 'node:path';
import { SETTINGS_FILE_ENV } from '../../../inspect/src/settings';
import { Editor, SURFACE_ENV } from '../../../inspect/src/host/usage';
import { editorSettingsPath } from './editor-settings';

const STOP_ON_STDIN_END = 'FEEGA_STOP_ON_STDIN_END';
const ON = '1';
const CACHE_DIR = 'editor-data';
const DICTATION_APP_ENV = 'FEEGA_DICTATION_APP';

export type EnvOptions = { editorPort: number; cloud: boolean };

export function cliEnv(base: NodeJS.ProcessEnv, options: EnvOptions, userData: string, dictationApp?: string): NodeJS.ProcessEnv {
  const { FEEGA_CLOUD: _inherited, ...rest } = base;
  return {
    ...rest,
    ELECTRON_RUN_AS_NODE: ON,
    [STOP_ON_STDIN_END]: ON,
    FORCE_COLOR: '0',
    XDG_CACHE_HOME: join(userData, CACHE_DIR),
    [SETTINGS_FILE_ENV]: editorSettingsPath(userData),
    [SURFACE_ENV]: Editor.Desktop,
    ...(options.cloud ? { FEEGA_CLOUD: ON } : {}),
    ...(dictationApp ? { [DICTATION_APP_ENV]: dictationApp } : {})
  };
}
