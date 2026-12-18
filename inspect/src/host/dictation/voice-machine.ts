import { execFile } from 'node:child_process';
import { mkdir, open, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { ViewMessage } from '../../messages';
import { macSupported, type MacPort } from './dictation-macos';
import { fetchTo, place, VOICE_MODEL } from './voice-fetch';
import { voiceSetup } from './voice-setup';
import { modelDirOf, type WhisperPort } from './whisper';

const run = promisify(execFile);

const BREW_PATHS = ['/opt/homebrew/bin/brew', '/usr/local/bin/brew'];
const BREW_OUTPUT_MAX_BYTES = 64 * 1024 * 1024;
const LOCK_FILE = 'whisper.lock';
const LOCK_STALE_MS = 30 * 60 * 1000;
const NO_AUTO_SETUP_ENV = 'FEEGA_NO_AUTO_SETUP';
const FLAG_ON = '1';
const EXISTS = 'EEXIST';

function lockOf(whisper: WhisperPort) {
  const dir = modelDirOf(whisper);
  const file = join(dir, LOCK_FILE);

  const created = async () => {
    await mkdir(dir, { recursive: true });
    const handle = await open(file, 'wx').catch((error: NodeJS.ErrnoException) => (error.code === EXISTS ? null : Promise.reject(error)));
    await handle?.writeFile(String(process.pid));
    await handle?.close();

    return handle !== null;
  };

  const abandoned = async () => {
    const info = await stat(file).catch(() => null);

    return info !== null && Date.now() - info.mtimeMs > LOCK_STALE_MS;
  };

  return {
    take: async () => {
      if (await created()) {
        return true;
      }
      if (!(await abandoned())) {
        return false;
      }
      await rm(file, { force: true });

      return created();
    },
    release: () => rm(file, { force: true })
  };
}

async function brewOf(whisper: WhisperPort): Promise<string | null> {
  const found = await Promise.all(BREW_PATHS.map(async (path) => ((await whisper.exists(path)) ? path : null)));

  return found.find((path) => path !== null) ?? null;
}

export const machineSetup = (whisper: WhisperPort, mac: MacPort, post: (message: ViewMessage) => void) => {
  return voiceSetup({
    platform: mac.platform,
    whisper,
    model: VOICE_MODEL,
    helperReady: () => macSupported(mac),
    brewPath: () => brewOf(whisper),
    exec: (command, args) => run(command, args, { maxBuffer: BREW_OUTPUT_MAX_BYTES }),
    download: fetchTo,
    place,
    post,
    autoSetup: whisper.env[NO_AUTO_SETUP_ENV] !== FLAG_ON,
    lock: lockOf(whisper)
  });
};
