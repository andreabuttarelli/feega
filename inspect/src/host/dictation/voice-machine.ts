import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { ViewMessage } from '../../messages';
import { macSupported, type MacPort } from './dictation-macos';
import { fetchTo, place, VOICE_MODEL } from './voice-fetch';
import { voiceSetup } from './voice-setup';
import type { WhisperPort } from './whisper';

const run = promisify(execFile);

const BREW_PATHS = ['/opt/homebrew/bin/brew', '/usr/local/bin/brew'];
const BREW_OUTPUT_MAX_BYTES = 64 * 1024 * 1024;

async function brewOf(whisper: WhisperPort): Promise<string | null> {
  const found = await Promise.all(BREW_PATHS.map(async (path) => ((await whisper.exists(path)) ? path : null)));

  return found.find((path) => path !== null) ?? null;
}

export const machineSetup = (whisper: WhisperPort, mac: MacPort, post: (message: ViewMessage) => void) =>
  voiceSetup({
    platform: mac.platform,
    whisper,
    model: VOICE_MODEL,
    helperReady: () => macSupported(mac),
    brewPath: () => brewOf(whisper),
    exec: (command, args) => run(command, args, { maxBuffer: BREW_OUTPUT_MAX_BYTES }),
    download: fetchTo,
    place,
    post
  });
