import { spawn as spawnChild, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { StringDecoder } from 'node:string_decoder';
import { agreementOf } from './agreement';
import type { Binding } from './engine';
import { EngineFailure, FailureKind, type TakeContext } from './engine-order';
import {
  MODEL_BASE,
  SPEECH_PACKS,
  normalizeLanguage,
  packFor,
  packTitle,
  packUrl,
  packsFor,
  type SpeechPack
} from './speech-packs';
import { WHISPER_MODEL_BASE } from './voice-models';
import type { Transcript, WhisperPort } from './whisper';

export enum ArchiveKind {
  TarGz = 'tar.gz',
  Zip = 'zip'
}

export enum FrameKind {
  Voice = 'v',
  Sound = 's',
  End = 'e'
}

export enum BloodEventKind {
  Ready = 'ready',
  Words = 'words',
  Language = 'language',
  End = 'end',
  Wrong = 'wrong'
}

export type BloodBuild = {
  what: string;
  url: string;
  archive: string;
  archiveKind: ArchiveKind;
  dir: string;
  binary: string;
  bytes: number;
  sha256: string;
};

export type BloodModel = {
  what: string;
  url: string;
  file: string;
  bytes: number;
  sha256: string;
};

export type BloodHost = {
  platform: NodeJS.Platform;
  arch: string;
  release: string;
  cpuFlags?: ReadonlySet<string>;
};

export type BloodFiles = {
  dir: string;
  binDir: string;
  modelsDir: string;
  binary: string;
  licenses: string[];
  vad: string;
  lid: string;
  whisper: string;
  lastLanguage: string;
};

export type BloodEvent =
  | { kind: BloodEventKind.Ready; voice: number }
  | { kind: BloodEventKind.Words; voice: number; words: string; maybe: string }
  | { kind: BloodEventKind.Language; voice: number; language: string; sure: number }
  | { kind: BloodEventKind.End; voice: number }
  | { kind: BloodEventKind.Wrong; voice: number; wrong: string };

export type BloodBinding = Omit<Binding, 'transcribe'> & {
  transcribe: (pcm: Int16Array, context?: TakeContext) => Promise<Transcript | null>;
  partial: (pcm: Int16Array) => Promise<Transcript | null>;
  close: () => void;
};

export type BloodPort = {
  files: BloodFiles;
  locale: string;
  spoken?: readonly string[];
  exists?: (path: string) => Promise<boolean>;
  spawn?: (binary: string, args: string[]) => ChildProcessWithoutNullStreams;
  startTimeoutMs?: number;
  voiceTimeoutMs?: number;
  onMissing?: (model: BloodModel) => void;
};

const RELEASE_BASE = 'https://github.com/forktheseguys/blood-stt/releases/download/v0.1.2';

const BLOOD_DIR_ENV = 'FEEGA_BLOOD_STT_HOME';
const BLOOD_DIR = ['.feega', 'blood-stt'];
const BIN_SUBDIR = 'bin';
const MODELS_SUBDIR = 'models';
const LAST_LANGUAGE_FILE = 'last-language';

const MIN_DARWIN_MAJOR = 24;
const AVX2_FLAG = 'avx2';
const AVX512_FLAGS = [
  'avx512f',
  'avx512bw',
  'avx512cd',
  'avx512dq',
  'avx512vl',
  'avx512ifma',
  'avx512vbmi',
  'avx512_vbmi2',
  'avx512_vnni',
  'avx512_bitalg',
  'avx512_vpopcntdq',
  'gfni',
  'vaes',
  'vpclmulqdq',
  'sha_ni'
];

const FRAME_HEADER_BYTES = 5;
const VOICE_ID_BYTES = 4;
const SOUND_CHUNK_BYTES = 32_000;
const MIN_LANGUAGE_SURE = 0.8;
const MIN_AGREEMENT = 0.6;
const SURE_AFTER_SAMPLES = 4 * 16_000;
const MAX_ATTEMPTS = 3;
const DEFAULT_START_TIMEOUT_MS = 15_000;
const DEFAULT_VOICE_TIMEOUT_MS = 45_000;
const DEFAULT_LANGUAGE = 'en';
const ANY_LANGUAGE = '';
const ENGINE_WHAT = 'blood-stt speech engine';

export const BLOOD_LICENSES = ['LICENSE', 'NOTICE', 'THIRD-PARTY.md'] as const;

const MAC_ARM64_BUILD: BloodBuild = {
  what: ENGINE_WHAT,
  url: `${RELEASE_BASE}/blood-stt-mac-arm64.tar.gz`,
  archive: 'blood-stt-mac-arm64.tar.gz',
  archiveKind: ArchiveKind.TarGz,
  dir: 'blood-stt-mac-arm64',
  binary: 'blood-stt',
  bytes: 916373,
  sha256: '2032416655ed82a06e3795b3966abe46e7d7b6d7913bb808501ea488ce628bac'
};

const LINUX_X64_BUILD: BloodBuild = {
  what: ENGINE_WHAT,
  url: `${RELEASE_BASE}/blood-stt-linux-x64.tar.gz`,
  archive: 'blood-stt-linux-x64.tar.gz',
  archiveKind: ArchiveKind.TarGz,
  dir: 'blood-stt-linux-x64',
  binary: 'blood-stt',
  bytes: 867385,
  sha256: '09ecc636c2480c8bd992a8fb01e517700daa8a3d481551dd273e5c0a2f2fe24b'
};

const LINUX_X64_AVX512_BUILD: BloodBuild = {
  what: ENGINE_WHAT,
  url: `${RELEASE_BASE}/blood-stt-linux-x64-avx512.tar.gz`,
  archive: 'blood-stt-linux-x64-avx512.tar.gz',
  archiveKind: ArchiveKind.TarGz,
  dir: 'blood-stt-linux-x64-avx512',
  binary: 'blood-stt',
  bytes: 874695,
  sha256: '7982fc761848e0b25ee2f4648b6b4ea7ec60872236c1e96e9bd7dbe09f36c23d'
};

const WINDOWS_X64_BUILD: BloodBuild = {
  what: ENGINE_WHAT,
  url: `${RELEASE_BASE}/blood-stt-windows-x64.zip`,
  archive: 'blood-stt-windows-x64.zip',
  archiveKind: ArchiveKind.Zip,
  dir: 'blood-stt-windows-x64',
  binary: 'blood-stt.exe',
  bytes: 1136489,
  sha256: '10381a2e4514b0a10e6ba9c7d87ed58811ec5c837dfc8a0d6c2e3d211216d1ad'
};

export const BLOOD_SUPPORT_MODELS: readonly BloodModel[] = [
  {
    what: 'Voice activity detector',
    url: `${MODEL_BASE}/silero_vad.onnx.gz`,
    file: 'silero_vad.onnx.gz',
    bytes: 1936861,
    sha256: '4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13'
  },
  {
    what: 'Language detector',
    url: `${MODEL_BASE}/tinylid.bin.gz`,
    file: 'tinylid.bin.gz',
    bytes: 3877996,
    sha256: '40237963d6012b31ac8a62a3efe887f0a1a1a07ed6dd99bf0b3e48b739029876'
  }
];

export const WHISPER_MODEL: BloodModel = {
  what: 'Speech model for any other language',
  url: `${WHISPER_MODEL_BASE}/ggml-base-q5_1.bin`,
  file: 'ggml-base-q5_1.bin',
  bytes: 59707625,
  sha256: '422f1ae452ade6f30a004d7e5c6a43195e4433bc370bf23fac9cc591f01a8898'
};

export function packModelOf(pack: SpeechPack): BloodModel {
  return {
    what: packTitle(pack),
    url: packUrl(pack),
    file: pack.file,
    bytes: pack.bytes,
    sha256: pack.sha256
  };
}

export function bloodModelsFor(locale: string): BloodModel[] {
  const initial = packFor(locale) ?? packFor(DEFAULT_LANGUAGE)!;

  return [packModelOf(initial), ...BLOOD_SUPPORT_MODELS];
}

export function cpuFlagsOf(cpuinfo: string): Set<string> {
  const flags = new Set<string>();
  for (const line of cpuinfo.split('\n')) {
    const match = /^flags\s*:\s*(.+)$/.exec(line);
    if (!match) {
      continue;
    }
    for (const token of match[1].toLowerCase().split(/\s+/)) {
      if (token) {
        flags.add(token);
      }
    }
  }

  return flags;
}

export function hostCpuFlags(platform: NodeJS.Platform): Set<string> | undefined {
  if (platform !== 'linux') {
    return undefined;
  }
  try {
    return cpuFlagsOf(readFileSync('/proc/cpuinfo', 'utf8'));
  } catch {
    return new Set();
  }
}

export function bloodBuildOf(host: BloodHost): BloodBuild | null {
  if (host.platform === 'darwin') {
    const major = Number(host.release.split('.')[0]);
    if (host.arch === 'arm64' && Number.isFinite(major) && major >= MIN_DARWIN_MAJOR) {
      return MAC_ARM64_BUILD;
    }

    return null;
  }

  if (host.platform === 'linux') {
    if (host.arch !== 'x64') {
      return null;
    }
    if (host.cpuFlags && !host.cpuFlags.has(AVX2_FLAG)) {
      return null;
    }
    if (host.cpuFlags && AVX512_FLAGS.every((flag) => host.cpuFlags!.has(flag))) {
      return LINUX_X64_AVX512_BUILD;
    }

    return LINUX_X64_BUILD;
  }

  if (host.platform === 'win32' && host.arch === 'x64') {
    return WINDOWS_X64_BUILD;
  }

  return null;
}

export const bloodDirOf = (port: Pick<WhisperPort, 'home' | 'env'>) => join(port.env[BLOOD_DIR_ENV] ?? port.home, ...BLOOD_DIR);

export function bloodFilesOf(dir: string, build: BloodBuild): BloodFiles {
  const binDir = join(dir, BIN_SUBDIR);
  const modelsDir = join(dir, MODELS_SUBDIR);

  return {
    dir,
    binDir,
    modelsDir,
    binary: join(binDir, build.binary),
    licenses: BLOOD_LICENSES.map((name) => join(binDir, name)),
    vad: join(modelsDir, BLOOD_SUPPORT_MODELS[0].file),
    lid: join(modelsDir, BLOOD_SUPPORT_MODELS[1].file),
    whisper: join(modelsDir, WHISPER_MODEL.file),
    lastLanguage: join(dir, LAST_LANGUAGE_FILE)
  };
}

export function encodeFrame(kind: FrameKind, voice: number, body?: Uint8Array): Buffer {
  const extra = body?.byteLength ?? 0;
  const out = Buffer.allocUnsafe(FRAME_HEADER_BYTES + VOICE_ID_BYTES + extra);
  out[0] = kind.charCodeAt(0);
  out.writeUInt32LE(VOICE_ID_BYTES + extra, 1);
  out.writeUInt32LE(voice, FRAME_HEADER_BYTES);
  if (body && extra > 0) {
    out.set(body, FRAME_HEADER_BYTES + VOICE_ID_BYTES);
  }

  return out;
}

export function parseBloodEvent(line: string): BloodEvent | null {
  let row: Record<string, unknown>;
  try {
    row = JSON.parse(line) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (typeof row.voice !== 'number') {
    return null;
  }
  if (typeof row.wrong === 'string') {
    return { kind: BloodEventKind.Wrong, voice: row.voice, wrong: row.wrong };
  }
  if (row.ready === true) {
    return { kind: BloodEventKind.Ready, voice: row.voice };
  }
  if (row.end === true) {
    return { kind: BloodEventKind.End, voice: row.voice };
  }
  if (typeof row.language === 'string' && typeof row.sure === 'number') {
    return { kind: BloodEventKind.Language, voice: row.voice, language: row.language, sure: row.sure };
  }
  if (typeof row.words === 'string') {
    return { kind: BloodEventKind.Words, voice: row.voice, words: row.words, maybe: typeof row.maybe === 'string' ? row.maybe : '' };
  }

  return null;
}

type VoiceResult = {
  text: string;
  detected: { language: string; sure: number } | null;
};

type LiveProcess = {
  child: ChildProcessWithoutNullStreams;
  ready: Promise<void>;
  onEvent: (handler: (event: BloodEvent) => void) => void;
  onExit: (handler: (reason: string) => void) => void;
  close: () => void;
};

type ActiveProcess = {
  process: LiveProcess;
  packFile: string;
};

const defaultExists = (path: string) => access(path).then(() => true, () => false);

const defaultSpawn = (binary: string, args: string[]) => spawnChild(binary, args, { stdio: ['pipe', 'pipe', 'pipe'] });

function startProcess(port: BloodPort, modelPath: string): LiveProcess {
  const spawn = port.spawn ?? defaultSpawn;
  const startTimeoutMs = port.startTimeoutMs ?? DEFAULT_START_TIMEOUT_MS;
  const child = spawn(port.files.binary, [modelPath, port.files.vad, port.files.lid]);
  const decoder = new StringDecoder('utf8');
  let buffer = '';
  let eventSink: ((event: BloodEvent) => void) | null = null;
  let exitSink: ((reason: string) => void) | null = null;
  let closed = false;
  let resolveReady = () => undefined as void;
  let rejectReady = (_error: Error) => undefined as void;

  const ready = new Promise<void>((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });

  const timer = setTimeout(() => {
    fail('blood-stt: startup timed out');
    child.kill();
  }, startTimeoutMs);
  timer.unref();

  function fail(message: string) {
    if (closed) {
      return;
    }
    closed = true;
    clearTimeout(timer);
    rejectReady(new EngineFailure(FailureKind.Service, message));
    exitSink?.(message);
  }

  function handleLine(line: string) {
    if (!line) {
      return;
    }
    const event = parseBloodEvent(line);
    if (!event) {
      return;
    }
    if (event.kind === BloodEventKind.Ready) {
      clearTimeout(timer);
      resolveReady();
      return;
    }
    if (event.kind === BloodEventKind.Wrong && event.voice === 0) {
      fail(`blood-stt: ${event.wrong}`);
      return;
    }
    eventSink?.(event);
  }

  child.stdout.on('data', (chunk: Buffer) => {
    buffer += decoder.write(chunk);
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      handleLine(line.trim());
    }
  });

  child.stdin.on('error', () => undefined);
  child.on('error', (error: Error) => fail(`blood-stt: ${error.message}`));
  child.on('close', (code: number | null) => {
    const rest = (buffer + decoder.end()).trim();
    if (rest) {
      handleLine(rest);
    }
    fail(`blood-stt exited (${code ?? 'signal'})`);
  });

  return {
    child,
    ready,
    onEvent: (handler) => (eventSink = handler),
    onExit: (handler) => (exitSink = handler),
    close() {
      if (closed) {
        return;
      }
      closed = true;
      clearTimeout(timer);
      try {
        child.stdin.end();
      } catch {
        child.kill();
      }
    }
  };
}

export function bloodBindingOf(port: BloodPort): BloodBinding {
  const exists = port.exists ?? defaultExists;
  const voiceTimeoutMs = port.voiceTimeoutMs ?? DEFAULT_VOICE_TIMEOUT_MS;
  const systemLanguage = normalizeLanguage(port.locale);
  const spokenLanguages = (port.spoken ?? []).map(normalizeLanguage);
  let live: ActiveProcess | null = null;
  let isReady = false;
  let nextVoice = 1;
  let partialLanguage: string | null = null;
  let queue: Promise<unknown> = Promise.resolve();

  const packPath = (pack: SpeechPack) => join(port.files.modelsDir, pack.file);

  async function installedPackFor(language: string): Promise<SpeechPack | null> {
    const matching = packsFor(language);
    for (const pack of matching) {
      if (await exists(packPath(pack))) {
        return pack;
      }
    }

    return null;
  }

  async function firstInstalledPack(): Promise<SpeechPack | null> {
    const preferred = packFor(systemLanguage) ?? packFor(DEFAULT_LANGUAGE);
    if (preferred && (await exists(packPath(preferred)))) {
      return preferred;
    }
    const checks = await Promise.all(SPEECH_PACKS.map(async (pack) => ((await exists(packPath(pack))) ? pack : null)));

    return checks.find((pack) => pack !== null) ?? null;
  }

  async function ready(): Promise<boolean> {
    const base = [port.files.binary, ...port.files.licenses, port.files.vad, port.files.lid];
    const [baseOk, pack] = await Promise.all([Promise.all(base.map(exists)), firstInstalledPack()]);

    return baseOk.every(Boolean) && pack !== null;
  }

  async function readLastLang(): Promise<string> {
    const raw = await readFile(port.files.lastLanguage, 'utf8').catch(() => '');

    return normalizeLanguage(raw);
  }

  async function writeLastLang(language: string): Promise<void> {
    const code = normalizeLanguage(language);
    if (!code) {
      return;
    }
    await mkdir(dirname(port.files.lastLanguage), { recursive: true }).catch(() => undefined);
    await writeFile(port.files.lastLanguage, code, 'utf8').catch(() => undefined);
  }

  async function candidatesOf(hint: string | null): Promise<string[]> {
    const last = await readLastLang();
    const raw = [hint ?? '', last, systemLanguage, ...spokenLanguages, DEFAULT_LANGUAGE];
    const list: string[] = [];
    for (const code of raw) {
      if (!code || list.includes(code)) {
        continue;
      }
      if (await installedPackFor(code)) {
        list.push(code);
      }
    }
    if (list.length > 0) {
      return list;
    }
    const fallback = await firstInstalledPack();

    return fallback ? [fallback.languages[0]] : [];
  }

  function dropLive() {
    live = null;
    isReady = false;
  }

  async function ensureLive(pack: SpeechPack): Promise<LiveProcess> {
    if (live && live.packFile === pack.file) {
      await live.process.ready;

      return live.process;
    }
    if (live) {
      const previous = live.process;
      dropLive();
      previous.close();
    }
    const started = startProcess(port, packPath(pack));
    live = { process: started, packFile: pack.file };
    started.onExit(() => {
      if (live?.process === started) {
        dropLive();
      }
    });
    try {
      await started.ready;
      isReady = true;

      return started;
    } catch (error) {
      if (live?.process === started) {
        dropLive();
      }
      throw error;
    }
  }

  async function runVoice(proc: LiveProcess, pcm: Int16Array, language: string): Promise<VoiceResult> {
    const voice = nextVoice++;

    return new Promise<VoiceResult>((resolve, reject) => {
      let text = '';
      let detected: { language: string; sure: number } | null = null;
      let done = false;

      const finish = (action: () => void) => {
        if (done) {
          return;
        }
        done = true;
        clearTimeout(timer);
        proc.onEvent(() => undefined);
        action();
      };

      const timer = setTimeout(() => {
        proc.close();
        if (live?.process === proc) {
          dropLive();
        }
        finish(() => reject(new EngineFailure(FailureKind.Service, 'blood-stt: transcription timed out')));
      }, voiceTimeoutMs);
      timer.unref();

      proc.onExit((reason) => {
        if (live?.process === proc) {
          dropLive();
        }
        finish(() => reject(new EngineFailure(FailureKind.Service, reason)));
      });

      proc.onEvent((event) => {
        if (event.voice !== voice) {
          return;
        }
        if (event.kind === BloodEventKind.Wrong) {
          finish(() => reject(new EngineFailure(FailureKind.Service, `blood-stt: ${event.wrong}`)));
          return;
        }
        if (event.kind === BloodEventKind.Words) {
          text = `${event.words}${event.maybe}`.trim();
          return;
        }
        if (event.kind === BloodEventKind.Language && event.sure >= MIN_LANGUAGE_SURE) {
          const code = normalizeLanguage(event.language);
          if (code) {
            detected = { language: code, sure: event.sure };
          }
          return;
        }
        if (event.kind === BloodEventKind.End) {
          finish(() => resolve({ text, detected }));
        }
      });

      const bytes = Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength);
      proc.child.stdin.write(encodeFrame(FrameKind.Voice, voice, Buffer.from(language, 'utf8')));
      for (let at = 0; at < bytes.length; at += SOUND_CHUNK_BYTES) {
        proc.child.stdin.write(encodeFrame(FrameKind.Sound, voice, bytes.subarray(at, at + SOUND_CHUNK_BYTES)));
      }
      proc.child.stdin.write(encodeFrame(FrameKind.End, voice));
    });
  }

  async function hearWhisper(pcm: Int16Array): Promise<string> {
    if (!(await exists(port.files.whisper))) {
      return '';
    }
    const proc = startProcess(port, port.files.whisper);
    try {
      await proc.ready;

      return (await runVoice(proc, pcm, ANY_LANGUAGE)).text;
    } catch {
      return '';
    } finally {
      proc.close();
    }
  }

  async function offerWhisper(pcm: Int16Array): Promise<void> {
    if (pcm.length < SURE_AFTER_SAMPLES || (await exists(port.files.whisper))) {
      return;
    }
    port.onMissing?.(WHISPER_MODEL);
  }

  async function runPartial(pcm: Int16Array): Promise<Transcript | null> {
    if (pcm.length === 0) {
      return { text: '', segments: [] };
    }
    if (!(await ready())) {
      return null;
    }
    const candidates = await candidatesOf(partialLanguage);
    const language = candidates[0];
    if (!language) {
      return null;
    }
    const pack = await installedPackFor(language);
    if (!pack) {
      return null;
    }
    const proc = await ensureLive(pack);
    const result = await runVoice(proc, pcm, language);
    if (result.detected && result.detected.language !== language) {
      const nextPack = await installedPackFor(result.detected.language);
      if (nextPack) {
        partialLanguage = result.detected.language;
      }
    }

    return { text: result.text, segments: [] };
  }

  async function runFinal(pcm: Int16Array, context?: TakeContext): Promise<Transcript | null> {
    if (pcm.length === 0) {
      return { text: '', segments: [] };
    }
    if (!(await ready())) {
      return null;
    }
    const hint = partialLanguage;
    partialLanguage = null;
    const queueLangs = await candidatesOf(hint);
    if (queueLangs.length === 0) {
      return null;
    }
    const tried = new Set<string>();
    let attempts = 0;
    let whisper: string | null = null;

    while (queueLangs.length > 0 && attempts < MAX_ATTEMPTS) {
      const language = queueLangs.shift()!;
      if (tried.has(language)) {
        continue;
      }
      const pack = await installedPackFor(language);
      if (!pack) {
        continue;
      }
      tried.add(language);
      attempts += 1;
      const proc = await ensureLive(pack);
      const result = await runVoice(proc, pcm, language);
      if (result.detected) {
        const detected = result.detected.language;
        if (detected === language) {
          if (result.text) {
            await writeLastLang(detected);
          }

          return { text: result.text, segments: [] };
        }
        const detectedPack = await installedPackFor(detected);
        if (!detectedPack) {
          if (context) {
            context.language = detected;
          }
          const missing = packFor(detected);
          if (missing) {
            port.onMissing?.(packModelOf(missing));
          }
          const text = await hearWhisper(pcm);

          return text ? { text, segments: [] } : null;
        }
        if (!tried.has(detected) && attempts < MAX_ATTEMPTS) {
          queueLangs.unshift(detected);
          continue;
        }
        if (result.text) {
          await writeLastLang(language);
        }

        return { text: result.text, segments: [] };
      }
      whisper ??= await hearWhisper(pcm);
      const agrees = whisper === '' || agreementOf(result.text, whisper) >= MIN_AGREEMENT;
      if (result.text && agrees) {
        await offerWhisper(pcm);
        await writeLastLang(language);

        return { text: result.text, segments: [] };
      }
    }
    await offerWhisper(pcm);

    return { text: whisper ?? '', segments: [] };
  }

  function enqueue<T>(work: () => Promise<T>): Promise<T> {
    const next = queue.then(work, work);
    queue = next.then(() => undefined, () => undefined);

    return next;
  }

  return {
    ready,

    loaded: () => isReady,

    async warm() {
      if (!(await ready())) {
        return;
      }
      await enqueue(async () => {
        const candidates = await candidatesOf(null);
        const pack = candidates[0] ? await installedPackFor(candidates[0]) : null;
        if (!pack) {
          return;
        }
        await ensureLive(pack).catch(() => undefined);
      });
    },

    partial: (pcm) => enqueue(() => runPartial(pcm)),

    transcribe: (pcm, context) => enqueue(() => runFinal(pcm, context)),

    close() {
      const active = live;
      dropLive();
      active?.process.close();
    }
  };
}
