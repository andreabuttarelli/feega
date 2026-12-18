import { join } from 'node:path';
import { DictationState, ToView, type ViewMessage } from '../../messages';
import { findCli, findModel, modelDirOf, type WhisperPort } from './whisper';

export type VoiceModel = { url: string; file: string; bytes: number; sha256: string };

export type Fetched = { bytes: number; sha256: string };

export type SetupPort = {
  platform: NodeJS.Platform;
  whisper: WhisperPort;
  model: VoiceModel;
  helperReady: () => Promise<boolean>;
  brewPath: () => Promise<string | null>;
  exec: (command: string, args: string[]) => Promise<unknown>;
  download: (url: string, to: string, onBytes: (received: number) => void) => Promise<Fetched>;
  place: (from: string, to: string) => Promise<unknown>;
  post: (message: ViewMessage) => void;
};

const PARTIAL = '.part';
const FORMULA = 'whisper-cpp';
const BREW_COMMAND = `brew install ${FORMULA}`;
const PERCENT = 100;

const NOTICES = {
  tools: 'Voice needs Apple command line tools. Run in Terminal: xcode-select --install',
  noBrew: `Voice needs Whisper. Install Homebrew (brew.sh), then run: ${BREW_COMMAND}`,
  brewFailed: `Whisper did not install. Run in Terminal: ${BREW_COMMAND}`,
  downloadFailed: 'The voice model download failed. Click Talk to try again.',
  installing: 'Installing Whisper with Homebrew',
  downloading: 'Downloading the voice model'
};

export function voiceSetup(port: SetupPort) {
  let running: Promise<void> | null = null;

  const say = (state: DictationState, rest: { notice?: string; percent?: number } = {}) => port.post({ kind: ToView.Dictation, state, ...rest });
  const stuck = (notice: string) => say(DictationState.NeedsSetup, { notice });

  async function readiness(): Promise<DictationState> {
    if (port.platform !== 'darwin') {
      return DictationState.Unavailable;
    }
    const [helper, cli, model] = await Promise.all([port.helperReady(), findCli(port.whisper), findModel(port.whisper)]);

    return helper && cli && model ? DictationState.Ready : DictationState.NeedsSetup;
  }

  async function installCli(): Promise<boolean> {
    const brew = await port.brewPath();
    if (!brew) {
      stuck(NOTICES.noBrew);
      return false;
    }
    say(DictationState.SettingUp, { notice: NOTICES.installing });
    await port.exec(brew, ['install', FORMULA]).catch(() => undefined);
    if (await findCli(port.whisper)) {
      return true;
    }
    stuck(NOTICES.brewFailed);

    return false;
  }

  async function fetchModel(): Promise<boolean> {
    const { model } = port;
    const target = join(modelDirOf(port.whisper), model.file);
    const partial = `${target}${PARTIAL}`;
    let shown = -1;
    const progress = (received: number) => {
      const percent = Math.min(PERCENT, Math.floor((received / model.bytes) * PERCENT));
      if (percent === shown) {
        return;
      }
      shown = percent;
      say(DictationState.SettingUp, { notice: NOTICES.downloading, percent });
    };
    progress(0);
    const got = await port.download(model.url, partial, progress).catch(() => null);
    if (!got || got.bytes !== model.bytes || got.sha256 !== model.sha256) {
      await port.whisper.remove(partial);
      stuck(NOTICES.downloadFailed);
      return false;
    }
    await port.place(partial, target);

    return true;
  }

  async function run() {
    if (!(await port.helperReady())) {
      stuck(NOTICES.tools);
      return;
    }
    if (!(await findCli(port.whisper)) && !(await installCli())) {
      return;
    }
    if (!(await findModel(port.whisper)) && !(await fetchModel())) {
      return;
    }
    say(await readiness());
  }

  return {
    readiness,

    async ready(): Promise<boolean> {
      const state = await readiness();
      if (state === DictationState.Ready) {
        return true;
      }
      if (state === DictationState.NeedsSetup) {
        running ??= run().finally(() => (running = null));
        await running;
      }

      return false;
    }
  };
}
