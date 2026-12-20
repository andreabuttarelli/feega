import { join } from 'node:path';
import { DictationState, ToView, type ViewMessage } from '../../messages';
import { findCli, findModel, modelDirOf, type WhisperPort } from './whisper';

export type VoiceModel = { url: string; file: string; bytes: number; sha256: string };

export type Fetched = { bytes: number; sha256: string };

export type EngineSource = { what: string; bytes: number };

export type SetupPort = {
  platform: NodeJS.Platform;
  whisper: WhisperPort;
  model: VoiceModel;
  binding: { ready: () => Promise<boolean>; install: () => Promise<boolean> };
  apple: () => Promise<boolean>;
  brewPath: () => Promise<string | null>;
  exec: (command: string, args: string[]) => Promise<unknown>;
  download: (url: string, to: string, onBytes: (received: number) => void) => Promise<Fetched>;
  place: (from: string, to: string) => Promise<unknown>;
  post: (message: ViewMessage) => void;
  engineSource: EngineSource;
  consent: (question: string) => Promise<boolean>;
  lock: { take: () => Promise<boolean>; release: () => Promise<void> };
};

enum SetupMode {
  Quiet,
  Loud
}

const PARTIAL = '.part';
const FORMULA = 'whisper-cpp';
const BREW_COMMAND = `brew install ${FORMULA}`;
const PERCENT = 100;
const BYTES_PER_MB = 1_000_000;

const NOTICES = {
  engineFailed: 'The voice engine did not install. Check your connection, then click Talk to try again.',
  noBrew: `Voice needs Whisper. Install Homebrew (brew.sh), then run: ${BREW_COMMAND}`,
  brewFailed: `Whisper did not install. Run in Terminal: ${BREW_COMMAND}`,
  downloadFailed: 'The voice model download failed. Click Talk to try again.',
  elsewhere: 'Voice is being set up in another window. Click Talk again when it is done.',
  installing: 'Installing Whisper with Homebrew',
  installingEngine: 'Installing the voice engine',
  downloading: 'Downloading the voice model'
};

const megabytes = (bytes: number) => `about ${Math.round(bytes / BYTES_PER_MB)} MB`;

export function voiceSetup(port: SetupPort) {
  let running: Promise<void> | null = null;
  let mode = SetupMode.Quiet;

  const say = (state: DictationState, rest: { notice?: string; percent?: number } = {}) => {
    const { notice, ...kept } = rest;
    port.post({ kind: ToView.Dictation, state, ...kept, ...(mode === SetupMode.Loud && notice ? { notice } : {}) });
  };
  const stuck = (notice: string) => say(DictationState.NeedsSetup, { notice });

  async function stateNow(): Promise<DictationState> {
    if (await port.apple()) {
      return DictationState.Ready;
    }
    const [engine, model] = await Promise.all([engineReady(), findModel(port.whisper)]);

    return engine && model ? DictationState.Ready : DictationState.NeedsSetup;
  }

  async function engineReady(): Promise<boolean> {
    return (await port.binding.ready()) || (await findCli(port.whisper)) !== null;
  }

  async function installBinding(): Promise<boolean> {
    say(DictationState.SettingUp, { notice: NOTICES.installingEngine });

    return port.binding.install().catch(() => false);
  }

  async function installEngine(): Promise<boolean> {
    if (await installBinding()) {
      return true;
    }
    if (port.platform === 'darwin') {
      return installCli();
    }
    stuck(NOTICES.engineFailed);

    return false;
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

  async function agreed(): Promise<boolean> {
    const [engine, model] = await Promise.all([engineReady(), findModel(port.whisper)]);
    const parts = [
      ...(engine ? [] : [`the voice engine (${port.engineSource.what}, ${megabytes(port.engineSource.bytes)})`]),
      ...(model ? [] : [`the Whisper model from ${new URL(port.model.url).host} (${megabytes(port.model.bytes)})`])
    ];
    const fallback = !engine && port.platform === 'darwin' ? ` If npm fails, Homebrew installs ${FORMULA}.` : '';

    return port.consent(`Talk needs a one-time download: ${parts.join(' and ')}.${fallback} Download now?`);
  }

  async function run() {
    if (!(await engineReady()) && !(await installEngine())) {
      return;
    }
    if (!(await findModel(port.whisper)) && !(await fetchModel())) {
      return;
    }
    say(await stateNow());
  }

  async function guarded() {
    if (!(await port.lock.take())) {
      stuck(NOTICES.elsewhere);
      return;
    }
    try {
      await run();
    } finally {
      await port.lock.release();
    }
  }

  function launch(next: SetupMode): Promise<void> {
    if (next === SetupMode.Loud) {
      mode = SetupMode.Loud;
    }
    if (!running) {
      mode = next;
      running = guarded().finally(() => (running = null));
    }

    return running;
  }

  return {
    readiness: async () => (running ? DictationState.SettingUp : stateNow()),

    async ready(): Promise<boolean> {
      const state = await stateNow();
      if (state === DictationState.Ready) {
        return true;
      }
      if (state === DictationState.NeedsSetup && (running || (await agreed()))) {
        await launch(SetupMode.Loud);
      }

      return false;
    }
  };
}
