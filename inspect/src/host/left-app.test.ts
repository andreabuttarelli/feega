import { existsSync, mkdirSync, mkdtempSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { expect, it } from 'vitest';
import { desktopSettingsPath } from './home/recents';
import { dropLeftApp } from './left-app';

const HOUR_S = 3600;

const leftBy = (ageS: number) => {
  const home = mkdtempSync(join(tmpdir(), 'feega-left-'));
  const data = dirname(desktopSettingsPath('darwin', {}, home));
  const old = join(data, 'updates/old');
  mkdirSync(join(old, 'Feega.app/Contents/Resources'), { recursive: true });
  writeFileSync(join(old, 'Feega.app/Contents/Resources/app.asar'), 'asar');
  writeFileSync(join(data, 'settings.json'), '{}');
  const at = Date.now() / 1000 - ageS;
  utimesSync(old, at, at);

  return { home, app: join(old, 'Feega.app'), settings: join(data, 'settings.json') };
};

it.skipIf(process.platform === 'win32')('removes the app the last update left behind, and nothing else', async () => {
  const { home, app, settings } = leftBy(HOUR_S);

  await dropLeftApp(home, 'darwin');

  expect(existsSync(app)).toBe(false);
  expect(existsSync(settings)).toBe(true);
});

it('leaves the copy of an update that is happening now', async () => {
  const { home, app } = leftBy(0);

  await dropLeftApp(home, 'darwin');

  expect(existsSync(app)).toBe(true);
});

it('does nothing on a Mac that never had the desktop app', async () => {
  await expect(dropLeftApp(mkdtempSync(join(tmpdir(), 'feega-none-')), 'darwin')).resolves.toBeUndefined();
});
