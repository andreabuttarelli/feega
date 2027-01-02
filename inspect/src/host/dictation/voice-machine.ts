import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { release } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { ViewMessage } from '../../messages';
import { DictationState, ToView } from '../../messages';
import { bloodBindingOf, bloodBuildOf, bloodDirOf, bloodFilesOf, bloodModelsFor, hostCpuFlags, type BloodBinding, type BloodBuild } from './blood-stt';
import type { SpeechPack } from './speech-packs';
import { macSupported, type MacPort } from './dictation-macos';
import { MIC_PACKAGE, micInstallArgsOf, micSourceOf } from './engine';
import { captureSpawn, type LiveTakes } from './capture';
import { bindingOf, engineSourceOf, installArgsOf, isWav, nativeLoader, pcmOfWav, platformPackageOf, prefixOf } from './engine';
import { macSpawn, macWarm } from './dictation-macos';
import { micLoader, nodeMic } from './mic-source';
import { childEnvOf } from '../child-env';
import { fetchTo, place, unpackBlood, VOICE_MODEL } from './voice-fetch';
import { voiceSetup, type BloodSetup, type VoiceDeclined } from './voice-setup';
import { findModel, modelDirOf, type WhisperPort } from './whisper';

const run = promisify(execFile);

const BREW_PATHS = ['/opt/homebrew/bin/brew', '/usr/local/bin/brew'];
const BREW_OUTPUT_MAX_BYTES = 64 * 1024 * 1024;
const LOCK_FILE = 'whisper.lock';
const LOCK_STALE_MS = 30 * 60 * 1000;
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

const SAMPLE_RATE = '16000';
const COPY_ID_LENGTH = 8;
const NO_LIVE_LOCALE = '-';

export async function pcmOfRecording(mac: MacPort, live: LiveTakes, audio: string): Promise<Int16Array> {
  const take = live.get(audio);
  if (take) {
    return take();
  }
  const file = await readFile(audio);
  if (isWav(file)) {
    return pcmOfWav(file);
  }
  const wav = `${audio.replace(/\.[^.]+$/, '')}.${randomUUID().slice(0, COPY_ID_LENGTH)}.wav`;
  try {
    await mac.exec('afconvert', ['-f', 'WAVE', '-d', `LEI16@${SAMPLE_RATE}`, '-c', '1', audio, wav]);

    return pcmOfWav(await readFile(wav));
  } finally {
    await rm(wav, { force: true });
  }
}

export const recordingExtOf = (platform: NodeJS.Platform) => (platform === 'darwin' ? 'caf' : 'wav');

export function machineSpawn(mac: MacPort, whisper: WhisperPort, live: LiveTakes, locale: string, bloodReady: () => Promise<boolean> = async () => false) {
  if (mac.platform === 'darwin') {
    return async (on: Parameters<ReturnType<typeof macSpawn>>[0], recordTo: string) => macSpawn(mac, (await bloodReady()) ? NO_LIVE_LOCALE : locale)(on, recordTo);
  }

  return captureSpawn({ source: nodeMic(micLoader(prefixOf(modelDirOf(whisper)))), write: (path, data) => writeFile(path, data), live });
}

export const machineWarm = (mac: MacPort, locale: string, bloodReady: () => Promise<boolean> = async () => false) =>
  mac.platform === 'darwin'
    ? async (on: Parameters<ReturnType<typeof macWarm>>[0], recordTo: string) => macWarm(mac, (await bloodReady()) ? NO_LIVE_LOCALE : locale)(on, recordTo)
    : undefined;

const TOOLS_NOTICE = 'Voice needs Apple command line tools. Run in Terminal: xcode-select --install';
const sessionDeclined: VoiceDeclined = { initial: false, packs: new Set() };

export function machineBinding(whisper: WhisperPort) {
  const prefix = prefixOf(modelDirOf(whisper));
  const binding = bindingOf(nativeLoader(prefix), () => findModel(whisper));
  const micNeeded = installArgsOf(prefix, process.platform, process.arch)?.some((arg) => arg.startsWith(MIC_PACKAGE)) ?? false;
  const micThere = () => !micNeeded || micLoader(prefix)() !== null;

  return {
    ...binding,
    ready: async () => (await binding.ready()) && micThere(),
    install: async () => {
      const args = installArgsOf(prefix, process.platform, process.arch);
      if (!args) {
        return false;
      }
      await run('npm', args, { env: childEnvOf(process.env), shell: process.platform === 'win32', maxBuffer: BREW_OUTPUT_MAX_BYTES });

      return (await binding.ready()) && micThere();
    }
  };
}

export type MachineBlood = { build: BloodBuild; binding: BloodBinding; setup: BloodSetup };

export function machineBlood(whisper: WhisperPort, locales: readonly string[], onMissingPack?: (pack: SpeechPack, language: string) => void): MachineBlood | null {
  const build = bloodBuildOf({ platform: process.platform, arch: process.arch, release: release(), cpuFlags: hostCpuFlags(process.platform) });
  if (!build) {
    return null;
  }
  const [locale] = locales;
  const dir = bloodDirOf(whisper);
  const files = bloodFilesOf(dir, build);
  const binding = bloodBindingOf({ files, locale, spoken: locales, exists: whisper.exists, onMissingPack });
  const prefix = prefixOf(modelDirOf(whisper));
  const micArgs = micInstallArgsOf(prefix, process.platform);
  const micSource = micSourceOf(process.platform);
  const micReady = () => micLoader(prefix)() !== null;
  const mic = micArgs && micSource
    ? {
        ready: async () => micReady(),
        install: async () => {
          await run('npm', micArgs, { env: childEnvOf(process.env), shell: process.platform === 'win32', maxBuffer: BREW_OUTPUT_MAX_BYTES });

          return micReady();
        },
        source: micSource
      }
    : undefined;

  const setup: BloodSetup = {
    build: { what: build.what, url: build.url, file: build.archive, bytes: build.bytes, sha256: build.sha256 },
    models: bloodModelsFor(locale),
    binaryReady: async () => (await Promise.all([files.binary, ...files.licenses].map(whisper.exists))).every(Boolean),
    modelReady: (file) => whisper.exists(join(files.modelsDir, file)),
    archivePath: () => join(dir, build.archive),
    modelPath: (file) => join(files.modelsDir, file),
    unpack: (archive) => unpackBlood(archive, build, files.binDir),
    mic
  };

  return { build, binding, setup };
}

export const machineSetup = (whisper: WhisperPort, mac: MacPort, post: (message: ViewMessage) => void, binding: ReturnType<typeof machineBinding>, apple: () => Promise<boolean>, blood?: BloodSetup) => {
  const setup = voiceSetup({
    platform: mac.platform,
    whisper,
    model: VOICE_MODEL,
    binding,
    apple,
    brewPath: () => brewOf(whisper),
    exec: (command, args) => run(command, args, { maxBuffer: BREW_OUTPUT_MAX_BYTES }),
    download: fetchTo,
    place,
    post,
    engineSource: engineSourceOf(mac.platform, process.arch),
    offer: (downloads) => post({ kind: ToView.VoiceOffer, downloads }),
    lock: lockOf(whisper),
    blood,
    declined: sessionDeclined
  });

  const supported = blood !== undefined || platformPackageOf(mac.platform, process.arch) !== null;
  const captureReady = async () => mac.platform !== 'darwin' || (await macSupported(mac));

  return {
    readiness: async () => {
      if (!blood && (await apple())) {
        return DictationState.Ready;
      }
      if (!supported) {
        return DictationState.Unavailable;
      }

      return (await captureReady()) ? setup.readiness() : DictationState.NeedsSetup;
    },

    ready: async () => {
      if (!blood && (await apple())) {
        return true;
      }
      if (!supported) {
        return false;
      }
      if (await captureReady()) {
        return setup.ready();
      }
      post({ kind: ToView.Dictation, state: DictationState.NeedsSetup, notice: TOOLS_NOTICE });

      return false;
    },

    offerPack: setup.offerPack,

    accept: setup.accept,

    decline: setup.decline
  };
};
