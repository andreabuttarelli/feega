import { execFile } from 'node:child_process';
import { stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { desktopSettingsPath } from './home/recents';

const SETTLED_MS = 10 * 60_000;

export async function dropLeftApp(home: string, platform: NodeJS.Platform = process.platform): Promise<void> {
  if (platform !== 'darwin') {
    return;
  }
  const old = join(dirname(desktopSettingsPath(platform, {}, home)), 'updates', 'old');
  const kept = await stat(old).catch(() => null);
  if (!kept || Date.now() - kept.mtimeMs < SETTLED_MS) {
    return;
  }

  await promisify(execFile)('/bin/rm', ['-rf', join(old, 'Feega.app')]).catch(() => undefined);
}
