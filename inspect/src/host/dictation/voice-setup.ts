import { join } from 'node:path';
import { DictationState, ToView, type ViewMessage, type VoiceDownload } from '../../messages';
import { findCli, findModel, modelDirOf, type WhisperPort } from './whisper';

export type VoiceModel = { url: string; file: string; bytes: number; sha256: string };

export type Fetched = { bytes: number; sha256: string };

export type EngineSource = { what: string; bytes: number };

export type BloodArtifact = { what: string; url: string; file: string; bytes: number; sha256: string };

export type BloodSetup = {
  build: BloodArtifact;
  models: readonly BloodArtifact[];
  binaryReady: () => Promise<boolean>;
  modelReady: (file: string) => Promise<boolean>;
  archivePath: () => string;
  modelPath: (file: string) => string;
  unpack: (archive: string) => Promise<boolean>;
  mic?: { ready: () => Promise<boolean>; install: () => Promise<boolean>; source: EngineSource };
};

export type VoiceDeclined = { initial: boolean; packs: Set<string> };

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
  offer: (downloads: VoiceDownload[]) => void;
  lock: { take: () => Promise<boolean>; release: () => Promise<void> };
  blood?: BloodSetup;
  declined?: VoiceDeclined;
};

enum SetupMode {
  Quiet,
  Loud
}

const PARTIAL = '.part';
const FORMULA = 'whisper-cpp';
const BREW_COMMAND = `brew install ${FORMULA}`;
const PERCENT = 100;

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

export function voiceSetup(port: SetupPort) {
  let running: Promise<void> | null = null;
  let mode = SetupMode.Quiet;
  let pendingPack: BloodArtifact | null = null;
  const declined: VoiceDeclined = port.declined ?? { initial: false, packs: new Set() };

  const say = (state: DictationState, rest: { notice?: string; percent?: number } = {}) => {
    const { notice, ...kept } = rest;
    port.post({ kind: ToView.Dictation, state, ...kept, ...(mode === SetupMode.Loud && notice ? { notice } : {}) });
  };
  const stuck = (notice: string) => say(DictationState.NeedsSetup, { notice });

  async function bloodMissing(blood: BloodSetup) {
    const [hasBin, hasModels, hasMic] = await Promise.all([
      blood.binaryReady(),
      Promise.all(blood.models.map((item) => blood.modelReady(item.file))),
      blood.mic ? blood.mic.ready() : Promise.resolve(true)
    ]);
    const needModels = blood.models.filter((_, index) => !hasModels[index]);

    return { needBin: !hasBin, needModels, needMic: !hasMic };
  }

  async function bloodReady(blood: BloodSetup): Promise<boolean> {
    const { needBin, needModels, needMic } = await bloodMissing(blood);

    return !needBin && needModels.length === 0 && !needMic;
  }

  async function stateNow(): Promise<DictationState> {
    if (port.blood && (await bloodReady(port.blood))) {
      return DictationState.Ready;
    }
    if (await port.apple()) {
      return DictationState.Ready;
    }
    if (port.blood) {
      return DictationState.NeedsSetup;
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

  async function fetchVerified(item: { url: string; bytes: number; sha256: string }, partial: string, onBytes: (received: number) => void): Promise<boolean> {
    const got = await port.download(item.url, partial, onBytes).catch(() => null);
    if (!got || got.bytes !== item.bytes || got.sha256 !== item.sha256) {
      await port.whisper.remove(partial);
      stuck(NOTICES.downloadFailed);
      return false;
    }

    return true;
  }

  async function installBlood(blood: BloodSetup): Promise<boolean> {
    const { needBin, needModels, needMic } = await bloodMissing(blood);
    const total = (needBin ? blood.build.bytes : 0) + needModels.reduce((sum, item) => sum + item.bytes, 0);
    let completed = 0;
    let shown = -1;
    const progress = (received: number) => {
      if (total <= 0) {
        return;
      }
      const percent = Math.min(PERCENT, Math.floor(((completed + received) / total) * PERCENT));
      if (percent === shown) {
        return;
      }
      shown = percent;
      say(DictationState.SettingUp, { notice: NOTICES.downloading, percent });
    };
    if (total > 0) {
      progress(0);
    }
    if (needBin) {
      const partial = `${blood.archivePath()}${PARTIAL}`;
      if (!(await fetchVerified(blood.build, partial, progress))) {
        return false;
      }
      const unpacked = await blood.unpack(partial).catch(() => false);
      await port.whisper.remove(partial);
      if (!unpacked || !(await blood.binaryReady())) {
        stuck(NOTICES.engineFailed);
        return false;
      }
      completed += blood.build.bytes;
    }
    for (const item of needModels) {
      const target = blood.modelPath(item.file);
      const partial = `${target}${PARTIAL}`;
      if (!(await fetchVerified(item, partial, progress))) {
        return false;
      }
      await port.place(partial, target);
      completed += item.bytes;
    }
    if (needMic && blood.mic) {
      say(DictationState.SettingUp, { notice: NOTICES.installingEngine });
      if (!(await blood.mic.install().catch(() => false))) {
        stuck(NOTICES.engineFailed);
        return false;
      }
    }

    return true;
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
    if (!(await fetchVerified(model, partial, progress))) {
      return false;
    }
    await port.place(partial, target);

    return true;
  }

  async function missing(): Promise<VoiceDownload[]> {
    if (port.blood) {
      const { needBin, needModels, needMic } = await bloodMissing(port.blood);
      const { build, mic } = port.blood;

      return [
        ...(needBin ? [{ what: build.what, source: new URL(build.url).host, bytes: build.bytes }] : []),
        ...needModels.map((item) => ({ what: item.what, source: new URL(item.url).host, bytes: item.bytes })),
        ...(needMic && mic ? [{ what: 'Microphone capture', source: mic.source.what, bytes: mic.source.bytes }] : [])
      ];
    }
    const [engine, model] = await Promise.all([engineReady(), findModel(port.whisper)]);
    const fallback = port.platform === 'darwin' ? ` (or Homebrew ${FORMULA} if npm fails)` : '';

    return [
      ...(engine ? [] : [{ what: 'Voice engine', source: `${port.engineSource.what}${fallback}`, bytes: port.engineSource.bytes }]),
      ...(model ? [] : [{ what: 'Whisper model', source: new URL(port.model.url).host, bytes: port.model.bytes }])
    ];
  }

  async function installPack(blood: BloodSetup, pack: BloodArtifact): Promise<boolean> {
    const target = blood.modelPath(pack.file);
    const partial = `${target}${PARTIAL}`;
    let shown = -1;
    const progress = (received: number) => {
      const percent = Math.min(PERCENT, Math.floor((received / pack.bytes) * PERCENT));
      if (percent === shown) {
        return;
      }
      shown = percent;
      say(DictationState.SettingUp, { notice: NOTICES.downloading, percent });
    };
    progress(0);
    if (!(await fetchVerified(pack, partial, progress))) {
      return false;
    }
    await port.place(partial, target);

    return true;
  }

  async function run() {
    if (port.blood && pendingPack) {
      const pack = pendingPack;
      pendingPack = null;
      if (!(await installPack(port.blood, pack))) {
        return;
      }
      say(await stateNow());
      return;
    }
    if (port.blood) {
      if (!(await installBlood(port.blood))) {
        return;
      }
      say(await stateNow());
      return;
    }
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
      if (port.blood) {
        if (await bloodReady(port.blood)) {
          return true;
        }
        if (declined.initial && (await port.apple())) {
          return true;
        }
        if (running) {
          await launch(SetupMode.Loud);
          return false;
        }
        pendingPack = null;
        port.offer(await missing());

        return false;
      }
      const state = await stateNow();
      if (state === DictationState.Ready) {
        return true;
      }
      if (state !== DictationState.NeedsSetup) {
        return false;
      }
      if (running) {
        await launch(SetupMode.Loud);
        return false;
      }
      pendingPack = null;
      port.offer(await missing());

      return false;
    },

    async offerPack(pack: BloodArtifact): Promise<void> {
      if (!port.blood || running || declined.packs.has(pack.file)) {
        return;
      }
      if (await port.blood.modelReady(pack.file)) {
        return;
      }
      pendingPack = pack;
      port.offer([{ what: pack.what, source: new URL(pack.url).host, bytes: pack.bytes }]);
    },

    accept: () => launch(SetupMode.Loud),

    decline() {
      if (pendingPack) {
        declined.packs.add(pendingPack.file);
        pendingPack = null;
        return;
      }
      declined.initial = true;
    }
  };
}
