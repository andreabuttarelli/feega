import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SettingKey } from '../../../inspect/src/settings';
import { editorSettings, editorSettingsPath } from './editor-settings';
import { describe, expect, it } from 'vitest';
import { cliEnv } from './cli-env';

const base = { PATH: '/opt/homebrew/bin:/usr/bin', HOME: '/Users/a' } as NodeJS.ProcessEnv;
const options = { editorPort: 0, cloud: false };

describe('cliEnv', () => {
  it('runs the launcher as node and keeps the merged PATH', () => {
    const env = cliEnv(base, options, '/data');

    expect(env).toMatchObject({ ELECTRON_RUN_AS_NODE: '1', FEEGA_STOP_ON_STDIN_END: '1', PATH: base.PATH });
  });

  it('asks the app to hold the computer awake through Electron', () => {
    expect(cliEnv(base, options, '/data').FEEGA_AWAKE_HOST).toBe('1');
  });

  it('gives AI adapters a writable cache under the app data', () => {
    expect(cliEnv(base, options, '/data').XDG_CACHE_HOME).toBe(join('/data', 'editor-data'));
  });

  it('keeps editor state out of the folder Chromium clears as its own Cache', () => {
    expect(cliEnv(base, options, '/data').XDG_CACHE_HOME?.toLowerCase()).not.toBe(join('/data', 'cache'));
  });

  it('turns Cloud on only when the setting is on', () => {
    expect(cliEnv(base, options, '/data').FEEGA_CLOUD).toBeUndefined();
    expect(cliEnv(base, { ...options, cloud: true }, '/data').FEEGA_CLOUD).toBe('1');
  });

  it('drops an inherited FEEGA_CLOUD when the setting is off', () => {
    expect(cliEnv({ ...base, FEEGA_CLOUD: '1' }, options, '/data').FEEGA_CLOUD).toBeUndefined();
  });

  it('points the editor at the settings file the desktop Settings page edits', () => {
    expect(cliEnv(base, options, '/data').FEEGA_SETTINGS_FILE).toBe(join('/data', 'editor-settings.json'));
  });

  it('points the host at the relay from Settings, and leaves the default when it is empty', () => {
    const dir = mkdtempSync(join(tmpdir(), 'feega-env-'));
    editorSettings(editorSettingsPath(dir)).set(SettingKey.RelayUrl, 'wss://relay.mine.dev');
    const empty = mkdtempSync(join(tmpdir(), 'feega-env-'));

    expect(cliEnv(base, options, dir).FEEGA_RELAY_URL).toBe('wss://relay.mine.dev');
    expect(cliEnv(base, options, empty).FEEGA_RELAY_URL).toBeUndefined();
  });

  it('reports usage as the desktop app, not npx', () => {
    expect(cliEnv(base, options, '/data').FEEGA_SURFACE).toBe('desktop');
  });

  it('hands the shipped dictation helper to the editor', () => {
    expect(cliEnv(base, options, '/data', '/res/dictation/Feega Dictation.app').FEEGA_DICTATION_APP).toBe('/res/dictation/Feega Dictation.app');
  });

  it('names no dictation helper when none is shipped', () => {
    expect(cliEnv(base, options, '/data').FEEGA_DICTATION_APP).toBeUndefined();
  });
});
