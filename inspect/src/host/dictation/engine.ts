import { createRequire } from 'node:module';
import { join } from 'node:path';
import type { Transcript } from './whisper';

const ENGINE_PACKAGE = '@fugood/whisper.node';
const ENGINE_VERSION = '1.1.3';
export const MIC_PACKAGE = 'node-web-audio-api';
const MIC_VERSION = '2.3.0';
const CAPTURING_HOSTS = ['linux', 'win32'];
const PREBUILT_PREFIX = '@fugood/node-whisper-';
const PREBUILT: Partial<Record<string, readonly string[]>> = {
  darwin: ['arm64', 'x64'],
  linux: ['arm64', 'x64'],
  win32: ['arm64', 'x64']
};
const WAV_HEADER_BYTES = 12;
const WAV_CHUNK_HEADER_BYTES = 8;
const DATA_CHUNK = 'data';
const SAMPLE_BYTES = 2;
const PREFIX_DIR = 'npm';
const AUTO_LANGUAGE = 'auto';

export type Context = {
  transcribeData: (data: ArrayBuffer, options: object) => { promise: Promise<{ result: string; segments: { text: string; t0: number; t1: number }[] }> };
};

export type Native = { loadWhisperModule: () => Promise<unknown>; initWhisper: (options: { filePath: string }) => Promise<Context> };

export type Binding = {
  ready: () => Promise<boolean>;
  loaded: () => boolean;
  warm: () => Promise<void>;
  transcribe: (pcm: Int16Array, language?: string) => Promise<Transcript | null>;
};

export const platformPackageOf = (platform: string, arch: string): string | null => (PREBUILT[platform]?.includes(arch) ? `${PREBUILT_PREFIX}${platform}-${arch}` : null);

export function installArgsOf(prefix: string, platform: string, arch: string): string[] | null {
  const prebuilt = platformPackageOf(platform, arch);
  if (!prebuilt) {
    return null;
  }

  const mic = CAPTURING_HOSTS.includes(platform) ? [`${MIC_PACKAGE}@${MIC_VERSION}`] : [];

  return ['install', '--prefix', prefix, '--omit=optional', '--no-audit', '--no-fund', '--no-package-lock', `${ENGINE_PACKAGE}@${ENGINE_VERSION}`, `${prebuilt}@${ENGINE_VERSION}`, ...mic];
}

const ENGINE_BYTES = 11_500_000;
const PREBUILT_BYTES = 4_400_000;
const MIC_BYTES = 46_800_000;

export function micInstallArgsOf(prefix: string, platform: string): string[] | null {
  if (!CAPTURING_HOSTS.includes(platform)) {
    return null;
  }

  return ['install', '--prefix', prefix, '--omit=optional', '--no-audit', '--no-fund', '--no-package-lock', `${MIC_PACKAGE}@${MIC_VERSION}`];
}

export function micSourceOf(platform: string): { what: string; bytes: number } | null {
  if (!CAPTURING_HOSTS.includes(platform)) {
    return null;
  }

  return { what: `npm package ${MIC_PACKAGE}`, bytes: MIC_BYTES };
}

export function engineSourceOf(platform: string, arch: string): { what: string; bytes: number } {
  const prebuilt = platformPackageOf(platform, arch);
  const mic = CAPTURING_HOSTS.includes(platform);
  const names = [ENGINE_PACKAGE, ...(prebuilt ? [prebuilt] : []), ...(mic ? [MIC_PACKAGE] : [])];

  return { what: `npm packages ${names.join(', ')}`, bytes: ENGINE_BYTES + (prebuilt ? PREBUILT_BYTES : 0) + (mic ? MIC_BYTES : 0) };
}

export const prefixOf = (whisperDir: string) => join(whisperDir, PREFIX_DIR);

export function nativeLoader(prefix: string): () => Promise<Native | null> {
  return async () => {
    try {
      return createRequire(join(prefix, 'node_modules', '_'))(ENGINE_PACKAGE) as Native;
    } catch {
      return null;
    }
  };
}

export const isWav = (file: Buffer) => file.toString('ascii', 0, 4) === 'RIFF';

export function pcmOfWav(wav: Buffer): Int16Array {
  let at = WAV_HEADER_BYTES;
  while (at + WAV_CHUNK_HEADER_BYTES <= wav.length) {
    const name = wav.toString('ascii', at, at + 4);
    const size = wav.readUInt32LE(at + 4);
    const start = at + WAV_CHUNK_HEADER_BYTES;
    if (name === DATA_CHUNK) {
      const bytes = Math.min(size, wav.length - start);
      const copy = new Uint8Array(wav.subarray(start, start + bytes - (bytes % SAMPLE_BYTES)));

      return new Int16Array(copy.buffer);
    }
    at = start + size + (size % 2);
  }

  return new Int16Array(0);
}

export function bindingOf(load: () => Promise<Native | null>, modelPath: () => Promise<string | null>): Binding {
  let context: Promise<Context | null> | null = null;
  let open: Context | null = null;

  const opened = async (): Promise<Context | null> => {
    const [native, model] = await Promise.all([load(), modelPath()]);
    if (!native || !model) {
      context = null;
      return null;
    }
    open = await native.initWhisper({ filePath: model });

    return open;
  };

  const loadedContext = () => (context ??= opened().catch(() => null));

  return {
    ready: async () => {
      const native = await load();

      return native !== null && (await native.loadWhisperModule().then(() => true, () => false));
    },

    loaded: () => open !== null,

    async warm() {
      await loadedContext();
    },

    async transcribe(pcm, language) {
      const ready = await loadedContext();
      if (!ready) {
        return null;
      }
      const copy = pcm.slice();
      const { result, segments } = await ready.transcribeData(copy.buffer, { language: language ?? AUTO_LANGUAGE }).promise;

      return {
        text: result.trim(),
        segments: segments.map((segment) => ({ text: segment.text.trim(), t: segment.t0, d: segment.t1 - segment.t0 }))
      };
    }
  };
}
