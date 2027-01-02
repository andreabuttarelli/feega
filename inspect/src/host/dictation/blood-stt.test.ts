import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ArchiveKind,
  BLOOD_LICENSES,
  BLOOD_SUPPORT_MODELS,
  BloodEventKind,
  FrameKind,
  bloodBindingOf,
  bloodBuildOf,
  bloodFilesOf,
  bloodModelsFor,
  cpuFlagsOf,
  encodeFrame,
  parseBloodEvent,
  type BloodModel
} from './blood-stt';
import { Engine, EngineFailure, FailureKind, transcribeIn, type Runners } from './engine-order';
import { appleLocaleOf } from './speech-packs';
import { unpackBlood } from './voice-fetch';

const AVX512_FLAGS = [
  'avx2',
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

const FAKE_SCRIPT = `
const path = require('node:path');
const mode = process.env.FAKE_BLOOD_MODE || 'ok';
const modelFile = path.basename(process.argv[2] || '');
const isWhisper = modelFile.startsWith('ggml-');
let buf = Buffer.alloc(0);
let voices = [];

function send(obj) {
  if (mode === 'split-utf8') {
    const raw = Buffer.from(JSON.stringify(obj) + '\\n', 'utf8');
    const mid = Math.floor(raw.length / 2);
    process.stdout.write(raw.subarray(0, mid));
    setImmediate(() => process.stdout.write(raw.subarray(mid)));
    return;
  }
  process.stdout.write(JSON.stringify(obj) + '\\n');
}

if (mode === 'crash-start') {
  process.exit(1);
}

send({ voice: 0, ready: true });

process.stdin.on('data', (chunk) => {
  buf = Buffer.concat([buf, chunk]);
  while (buf.length >= 5) {
    const kind = String.fromCharCode(buf[0]);
    const len = buf.readUInt32LE(1);
    if (buf.length < 5 + len) {
      break;
    }
    const payload = buf.subarray(5, 5 + len);
    buf = buf.subarray(5 + len);
    const voice = payload.readUInt32LE(0);
    const body = payload.subarray(4);
    if (kind === 'v') {
      voices[voice] = { lang: body.toString('utf8'), bytes: 0 };
    } else if (kind === 's' && voices[voice]) {
      voices[voice].bytes += body.length;
    } else if (kind === 'e' && voices[voice]) {
      const { lang, bytes } = voices[voice];
      if (mode === 'wrong') {
        send({ voice, wrong: 'decoder failed' });
        continue;
      }
      if (mode === 'crash-voice') {
        process.exit(2);
      }
      if (mode === 'silent-detector') {
        const heard = { it: 'muove il botone alla veraccia', es: 'Mueve el botón a la derecha.', ko: '' };
        send({ voice, words: isWhisper ? 'mueve el boton a la derecha' : heard[lang] || '' });
        send({ voice, end: true });
        continue;
      }
      if (isWhisper) {
        send({ voice, words: 'heard by whisper' });
        send({ voice, end: true });
        continue;
      }
      if (mode === 'retry-it') {
        if (lang === 'en') {
          send({ voice, words: '', maybe: '' });
          send({ voice, language: 'it', sure: 0.98 });
          send({ voice, end: true });
        } else {
          send({ voice, words: 'sposta il pulsante ' + bytes });
          send({ voice, language: 'it', sure: 0.98 });
          send({ voice, end: true });
        }
        continue;
      }
      if (mode === 'retry-fr') {
        if (lang !== 'fr' || modelFile !== 'fr-de.tzf.gz') {
          send({ voice, words: '' });
          send({ voice, language: 'fr', sure: 0.97 });
          send({ voice, end: true });
        } else {
          send({ voice, words: 'bonjour le monde' });
          send({ voice, language: 'fr', sure: 0.97 });
          send({ voice, end: true });
        }
        continue;
      }
      if (mode === 'short-it') {
        if (lang === 'it') {
          send({ voice, words: 'ciao' });
        } else {
          send({ voice, words: '' });
        }
        send({ voice, end: true });
        continue;
      }
      if (mode === 'short-empty') {
        send({ voice, words: '' });
        send({ voice, end: true });
        continue;
      }
      if (mode === 'outside-lang') {
        send({ voice, words: '' });
        send({ voice, language: 'fr', sure: 0.98 });
        send({ voice, end: true });
        continue;
      }
      if (mode === 'split-utf8') {
        send({ voice, words: 'più grande' });
        setImmediate(() => send({ voice, end: true }));
        continue;
      }
      send({ voice, words: modelFile + ':' + lang + ':' + bytes, maybe: '' });
      send({ voice, language: lang, sure: 0.97 });
      send({ voice, end: true });
    }
  }
});
`;

const createdDirs: string[] = [];

function makeFakeDir(options: { omitLicense?: string; packs?: string[]; whisper?: boolean } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'blood-test-'));
  createdDirs.push(dir);
  const script = join(dir, 'fake-blood.cjs');
  writeFileSync(script, FAKE_SCRIPT);
  const packs = options.packs ?? ['en-es-it-pt.tzf.gz'];
  const files = {
    dir,
    binDir: dir,
    modelsDir: dir,
    binary: script,
    licenses: BLOOD_LICENSES.map((name) => join(dir, name)),
    vad: join(dir, BLOOD_SUPPORT_MODELS[0].file),
    lid: join(dir, BLOOD_SUPPORT_MODELS[1].file),
    whisper: join(dir, 'ggml-base-q5_1.bin'),
    lastLanguage: join(dir, 'last-language')
  };
  if (options.whisper) {
    writeFileSync(files.whisper, 'w');
  }
  for (const name of BLOOD_LICENSES) {
    if (name !== options.omitLicense) {
      writeFileSync(join(dir, name), name);
    }
  }
  for (const file of [files.vad, files.lid]) {
    writeFileSync(file, 'm');
  }
  for (const pack of packs) {
    writeFileSync(join(dir, pack), 'p');
  }

  return { dir, files };
}

afterEach(() => {
  while (createdDirs.length > 0) {
    rmSync(createdDirs.pop()!, { recursive: true, force: true });
  }
});

describe('frame protocol', () => {
  it('encodes v, s and e frames with little-endian lengths and voice id', () => {
    const voice = encodeFrame(FrameKind.Voice, 1, Buffer.from('it'));
    expect(voice[0]).toBe('v'.charCodeAt(0));
    expect(voice.readUInt32LE(1)).toBe(6);
    expect(voice.readUInt32LE(5)).toBe(1);
    expect(voice.subarray(9).toString('utf8')).toBe('it');

    const pcm = Buffer.from([1, 2, 3, 4]);
    const sound = encodeFrame(FrameKind.Sound, 2, pcm);
    expect(sound[0]).toBe('s'.charCodeAt(0));
    expect(sound.readUInt32LE(1)).toBe(8);
    expect(sound.readUInt32LE(5)).toBe(2);
    expect(sound.subarray(9)).toEqual(pcm);

    const end = encodeFrame(FrameKind.End, 3);
    expect(end[0]).toBe('e'.charCodeAt(0));
    expect(end.readUInt32LE(1)).toBe(4);
    expect(end.readUInt32LE(5)).toBe(3);
    expect(end.length).toBe(9);
  });

  it('parses all stdout JSON event kinds', () => {
    expect(parseBloodEvent('{"voice":0,"ready":true}')).toEqual({ kind: BloodEventKind.Ready, voice: 0 });
    expect(parseBloodEvent('{"voice":1,"words":"hello","maybe":" world"}')).toEqual({ kind: BloodEventKind.Words, voice: 1, words: 'hello', maybe: ' world' });
    expect(parseBloodEvent('{"voice":1,"language":"it","sure":0.98}')).toEqual({ kind: BloodEventKind.Language, voice: 1, language: 'it', sure: 0.98 });
    expect(parseBloodEvent('{"voice":1,"end":true}')).toEqual({ kind: BloodEventKind.End, voice: 1 });
    expect(parseBloodEvent('{"voice":1,"wrong":"bad"}')).toEqual({ kind: BloodEventKind.Wrong, voice: 1, wrong: 'bad' });
    expect(parseBloodEvent('not json')).toBeNull();
  });

  it('picks the system language pack and support models on first setup, with en fallback', () => {
    expect(bloodModelsFor('fr-FR').map((m) => m.file)).toEqual([
      'fr-de.tzf.gz',
      'silero_vad.onnx.gz',
      'tinylid.bin.gz'
    ]);
    expect(bloodModelsFor('nb-NO').map((m) => m.file)).toEqual([
      'nl-sv-no-da-is-af.tzf.gz',
      'silero_vad.onnx.gz',
      'tinylid.bin.gz'
    ]);
    expect(bloodModelsFor('ca-ES').map((m) => m.file)).toEqual([
      'en-es-it-pt.tzf.gz',
      'silero_vad.onnx.gz',
      'tinylid.bin.gz'
    ]);
  });
});

describe('platform choice', () => {
  it('picks mac arm64 only on macOS 15 or newer', () => {
    const ok = bloodBuildOf({ platform: 'darwin', arch: 'arm64', release: '24.0.0' });
    expect(ok?.archive).toBe('blood-stt-mac-arm64.tar.gz');
    expect(ok?.archiveKind).toBe(ArchiveKind.TarGz);
    expect(ok?.sha256).toBe('2032416655ed82a06e3795b3966abe46e7d7b6d7913bb808501ea488ce628bac');

    expect(bloodBuildOf({ platform: 'darwin', arch: 'arm64', release: '23.6.0' })).toBeNull();
    expect(bloodBuildOf({ platform: 'darwin', arch: 'x64', release: '25.0.0' })).toBeNull();
  });

  it('picks linux x64 or avx512 based on cpu flags, never linux arm64', () => {
    const avx2 = bloodBuildOf({ platform: 'linux', arch: 'x64', release: '6.8.0', cpuFlags: new Set(['avx2']) });
    expect(avx2?.archive).toBe('blood-stt-linux-x64.tar.gz');

    const avx512 = bloodBuildOf({ platform: 'linux', arch: 'x64', release: '6.8.0', cpuFlags: new Set(AVX512_FLAGS) });
    expect(avx512?.archive).toBe('blood-stt-linux-x64-avx512.tar.gz');

    expect(bloodBuildOf({ platform: 'linux', arch: 'x64', release: '6.8.0', cpuFlags: new Set(['sse4_2']) })).toBeNull();
    expect(bloodBuildOf({ platform: 'linux', arch: 'arm64', release: '6.8.0' })).toBeNull();
  });

  it('picks windows x64 zip and leaves windows arm64 out', () => {
    const win = bloodBuildOf({ platform: 'win32', arch: 'x64', release: '10.0.22631' });
    expect(win?.archive).toBe('blood-stt-windows-x64.zip');
    expect(win?.archiveKind).toBe(ArchiveKind.Zip);
    expect(win?.binary).toBe('blood-stt.exe');

    expect(bloodBuildOf({ platform: 'win32', arch: 'arm64', release: '10.0.22631' })).toBeNull();
  });

  it('extracts flags from /proc/cpuinfo text', () => {
    const flags = cpuFlagsOf('processor\t: 0\nflags\t\t: fpu avx2 sse4_2\n');
    expect(flags.has('avx2')).toBe(true);
    expect(flags.has('avx512f')).toBe(false);
  });

  it('places binary and licenses in bin/ and models in models/', () => {
    const build = bloodBuildOf({ platform: 'darwin', arch: 'arm64', release: '25.0.0' })!;
    const files = bloodFilesOf('/home/u/.feega/blood-stt', build);
    expect(files.binary).toBe('/home/u/.feega/blood-stt/bin/blood-stt');
    expect(files.licenses).toEqual([
      '/home/u/.feega/blood-stt/bin/LICENSE',
      '/home/u/.feega/blood-stt/bin/NOTICE',
      '/home/u/.feega/blood-stt/bin/THIRD-PARTY.md'
    ]);
    expect(files.vad).toBe('/home/u/.feega/blood-stt/models/silero_vad.onnx.gz');
    expect(files.lid).toBe('/home/u/.feega/blood-stt/models/tinylid.bin.gz');
    expect(files.lastLanguage).toBe('/home/u/.feega/blood-stt/last-language');
  });
});

describe('live binding with a fake process', () => {
  const spawnFake = (mode: string) => (binary: string, args: string[]) => {
    const { spawn } = require('node:child_process');

    return spawn(process.execPath, [binary, ...args], { env: { ...process.env, FAKE_BLOOD_MODE: mode } });
  };

  it('requires LICENSE, NOTICE and THIRD-PARTY.md alongside the binary', async () => {
    const ok = makeFakeDir();
    const missingNotice = makeFakeDir({ omitLicense: 'NOTICE' });

    const readyBinding = bloodBindingOf({ files: ok.files, locale: 'en-US', spawn: spawnFake('ok') });
    const missingBinding = bloodBindingOf({ files: missingNotice.files, locale: 'en-US', spawn: spawnFake('ok') });

    expect(await readyBinding.ready()).toBe(true);
    expect(await missingBinding.ready()).toBe(false);
  });

  it('warms once and transcribes multiple takes over the same process', async () => {
    const { files } = makeFakeDir();
    let spawns = 0;
    const binding = bloodBindingOf({
      files,
      locale: 'en-US',
      spawn: (binary, args) => {
        spawns += 1;

        return spawnFake('ok')(binary, args);
      }
    });

    try {
      await binding.warm();
      expect(binding.loaded()).toBe(true);
      const first = await binding.transcribe(new Int16Array(1600));
      const second = await binding.transcribe(new Int16Array(3200));

      expect(spawns).toBe(1);
      expect(first?.text).toBe('en-es-it-pt.tzf.gz:en:3200');
      expect(second?.text).toBe('en-es-it-pt.tzf.gz:en:6400');
    } finally {
      binding.close();
    }
  });

  it('retries the take with the detected language when the starting language was wrong', async () => {
    const { files } = makeFakeDir();
    const binding = bloodBindingOf({ files, locale: 'en-US', spawn: spawnFake('retry-it') });

    try {
      const heard = await binding.transcribe(new Int16Array(2000));
      expect(heard).toEqual({ text: 'sposta il pulsante 4000', segments: [] });
    } finally {
      binding.close();
    }
  });

  it('retries into another installed pack, reopens the process and remembers the language', async () => {
    const { files } = makeFakeDir({ packs: ['en-es-it-pt.tzf.gz', 'fr-de.tzf.gz'] });
    const opened: string[] = [];
    const binding = bloodBindingOf({
      files,
      locale: 'en-US',
      spawn: (binary, args) => {
        opened.push(basename(args[0]));

        return spawnFake('retry-fr')(binary, args);
      }
    });

    try {
      const heard = await binding.transcribe(new Int16Array(2000));
      expect(heard).toEqual({ text: 'bonjour le monde', segments: [] });
      expect(opened).toEqual(['en-es-it-pt.tzf.gz', 'fr-de.tzf.gz']);
      expect(readFileSync(files.lastLanguage, 'utf8').trim()).toBe('fr');
    } finally {
      binding.close();
    }

    const openedNext: string[] = [];
    const second = bloodBindingOf({
      files,
      locale: 'en-US',
      spawn: (binary, args) => {
        openedNext.push(basename(args[0]));

        return spawnFake('ok')(binary, args);
      }
    });

    try {
      const heard = await second.transcribe(new Int16Array(1600));
      expect(openedNext).toEqual(['fr-de.tzf.gz']);
      expect(heard?.text).toBe('fr-de.tzf.gz:fr:3200');
    } finally {
      second.close();
    }
  });

  it('falls through remembered, locale and English on a short empty take, at most three attempts', async () => {
    const { files } = makeFakeDir({ packs: ['en-es-it-pt.tzf.gz', 'fr-de.tzf.gz'] });
    writeFileSync(files.lastLanguage, 'fr');
    const binding = bloodBindingOf({ files, locale: 'it-IT', spawn: spawnFake('short-it') });

    try {
      const heard = await binding.transcribe(new Int16Array(1600));
      expect(heard).toEqual({ text: 'ciao', segments: [] });
      expect(readFileSync(files.lastLanguage, 'utf8').trim()).toBe('it');
    } finally {
      binding.close();
    }

    writeFileSync(files.lastLanguage, 'fr');
    const opened: string[] = [];
    const silent = bloodBindingOf({
      files,
      locale: 'it-IT',
      spawn: (binary, args) => {
        opened.push(basename(args[0]));

        return spawnFake('short-empty')(binary, args);
      }
    });

    try {
      const heard = await silent.transcribe(new Int16Array(1600));
      expect(heard).toEqual({ text: '', segments: [] });
      expect(opened).toEqual(['fr-de.tzf.gz', 'en-es-it-pt.tzf.gz']);
      expect(readFileSync(files.lastLanguage, 'utf8').trim()).toBe('fr');
    } finally {
      silent.close();
    }
  });

  it('runs partials in one attempt and switches language for the next partial', async () => {
    const { files } = makeFakeDir({ packs: ['en-es-it-pt.tzf.gz', 'fr-de.tzf.gz'] });
    const opened: string[] = [];
    const binding = bloodBindingOf({
      files,
      locale: 'en-US',
      spawn: (binary, args) => {
        opened.push(basename(args[0]));

        return spawnFake('retry-fr')(binary, args);
      }
    });

    try {
      const first = await binding.partial(new Int16Array(1600));
      expect(first).toEqual({ text: '', segments: [] });
      expect(opened).toEqual(['en-es-it-pt.tzf.gz']);

      const second = await binding.partial(new Int16Array(3200));
      expect(second).toEqual({ text: 'bonjour le monde', segments: [] });
      expect(opened).toEqual(['en-es-it-pt.tzf.gz', 'fr-de.tzf.gz']);
    } finally {
      binding.close();
    }
  });

  it('keeps the language that agrees with Whisper when the detector is silent', async () => {
    const { files } = makeFakeDir({ whisper: true });
    const binding = bloodBindingOf({ files, locale: 'it-IT', spoken: ['it-IT', 'es-ES'], spawn: spawnFake('silent-detector') });

    try {
      const heard = await binding.transcribe(new Int16Array(1600));
      expect(heard?.text).toBe('Mueve el botón a la derecha.');
      expect(readFileSync(files.lastLanguage, 'utf8').trim()).toBe('es');
    } finally {
      binding.close();
    }
  });

  it('writes what Whisper heard when the detector is silent and no language agrees', async () => {
    const { files } = makeFakeDir({ whisper: true });
    const binding = bloodBindingOf({ files, locale: 'it-IT', spawn: spawnFake('silent-detector') });

    try {
      const heard = await binding.transcribe(new Int16Array(1600));
      expect(heard?.text).toBe('mueve el boton a la derecha');
      expect(existsSync(files.lastLanguage)).toBe(false);
    } finally {
      binding.close();
    }
  });

  it('offers Whisper only when a take long enough to recognize stays without a language', async () => {
    const { files } = makeFakeDir();
    const offered: string[] = [];
    const binding = bloodBindingOf({ files, locale: 'it-IT', spawn: spawnFake('silent-detector'), onMissing: (model) => void offered.push(model.file) });

    try {
      await binding.transcribe(new Int16Array(16_000));
      expect(offered).toEqual([]);
      await binding.transcribe(new Int16Array(5 * 16_000));
      expect(offered).toEqual(['ggml-base-q5_1.bin']);
    } finally {
      binding.close();
    }
  });

  it('does not lose the take when the detected language has no pack yet', async () => {
    const { files } = makeFakeDir({ whisper: true });
    const offered: string[] = [];
    const binding = bloodBindingOf({ files, locale: 'en-US', spawn: spawnFake('retry-fr'), onMissing: (model) => void offered.push(model.file) });

    try {
      const heard = await binding.transcribe(new Int16Array(1600));
      expect(heard?.text).toBe('heard by whisper');
      expect(offered).toEqual(['fr-de.tzf.gz']);
    } finally {
      binding.close();
    }
  });

  it('offers a missing pack and passes the detected language to the next engine', async () => {
    const { files } = makeFakeDir({ packs: ['en-es-it-pt.tzf.gz'] });
    const offered: BloodModel[] = [];
    const binding = bloodBindingOf({
      files,
      locale: 'en-US',
      spawn: spawnFake('retry-fr'),
      onMissing: (model) => void offered.push(model)
    });
    const fallback = { text: 'bonjour le monde', segments: [] };
    const tried: Engine[] = [];
    const appleLocales: string[] = [];

    try {
      const runners: Runners = {
        [Engine.Blood]: async (_audio, context) => {
          tried.push(Engine.Blood);

          return binding.transcribe(new Int16Array(2000), context);
        },
        [Engine.Apple]: async (_audio, context) => {
          tried.push(Engine.Apple);
          appleLocales.push(appleLocaleOf(context.language ?? '', 'en-US'));

          return fallback;
        },
        [Engine.Cloud]: async () => null,
        [Engine.Whisper]: async () => null
      };

      const heard = await transcribeIn([Engine.Blood, Engine.Apple, Engine.Whisper], runners, '/tmp/a.wav');
      expect(heard).toEqual(fallback);
      expect(tried).toEqual([Engine.Blood, Engine.Apple]);
      expect(appleLocales).toEqual(['fr-FR']);
      expect(offered.map((model) => model.file)).toEqual(['fr-de.tzf.gz']);
      expect(offered[0].what).toBe('French and German speech');

      writeFileSync(join(files.modelsDir, 'fr-de.tzf.gz'), 'p');
      const next = await binding.transcribe(new Int16Array(2000));
      expect(next).toEqual({ text: 'bonjour le monde', segments: [] });
    } finally {
      binding.close();
    }
  });

  it('surfaces a service error on wrong events so transcribeIn falls back', async () => {
    const { files } = makeFakeDir();
    const binding = bloodBindingOf({ files, locale: 'en-US', spawn: spawnFake('wrong') });

    try {
      await expect(binding.transcribe(new Int16Array(1600))).rejects.toMatchObject({ kind: FailureKind.Service });

      const runners: Runners = {
        [Engine.Blood]: () => binding.transcribe(new Int16Array(1600)),
        [Engine.Apple]: async () => ({ text: 'from apple', segments: [] }),
        [Engine.Cloud]: async () => null,
        [Engine.Whisper]: async () => null
      };
      expect(await transcribeIn([Engine.Blood, Engine.Apple], runners, '/tmp/a.wav')).toEqual({ text: 'from apple', segments: [] });
    } finally {
      binding.close();
    }
  });

  it('recovers and respawns after a mid-voice crash', async () => {
    const { files } = makeFakeDir();
    let attempt = 0;
    const binding = bloodBindingOf({
      files,
      locale: 'en-US',
      spawn: (binary, args) => {
        attempt += 1;

        return spawnFake(attempt === 1 ? 'crash-voice' : 'ok')(binary, args);
      }
    });

    try {
      await expect(binding.transcribe(new Int16Array(1600))).rejects.toBeInstanceOf(EngineFailure);
      expect(binding.loaded()).toBe(false);

      const recovered = await binding.transcribe(new Int16Array(1600));
      expect(recovered?.text).toBe('en-es-it-pt.tzf.gz:en:3200');
      expect(attempt).toBe(2);
    } finally {
      binding.close();
    }
  });

  it('decodes multi-byte UTF-8 lines split across stdout chunks', async () => {
    const { files } = makeFakeDir();
    const binding = bloodBindingOf({ files, locale: 'it-IT', spawn: spawnFake('split-utf8') });

    try {
      const heard = await binding.transcribe(new Int16Array(1600));
      expect(heard?.text).toBe('più grande');
    } finally {
      binding.close();
    }
  });
});

describe('unpacking the binary archive', () => {
  it('installs the binary with LICENSE, NOTICE and THIRD-PARTY.md and rejects archives missing any of them', async () => {
    const build = bloodBuildOf({ platform: 'darwin', arch: 'arm64', release: '25.0.0' })!;
    const root = mkdtempSync(join(tmpdir(), 'blood-unpack-'));
    createdDirs.push(root);
    const srcGood = join(root, 'good', build.dir);
    mkdirSync(srcGood, { recursive: true });
    writeFileSync(join(srcGood, build.binary), '#!/bin/sh\n');
    for (const license of BLOOD_LICENSES) {
      writeFileSync(join(srcGood, license), license);
    }
    const goodArchive = join(root, 'good.tar.gz');
    execFileSync('tar', ['-czf', goodArchive, '-C', join(root, 'good'), build.dir]);

    const binDir = join(root, 'out-good', 'bin');
    expect(await unpackBlood(goodArchive, build, binDir)).toBe(true);
    expect(existsSync(join(binDir, build.binary))).toBe(true);
    for (const license of BLOOD_LICENSES) {
      expect(existsSync(join(binDir, license))).toBe(true);
    }

    const srcBad = join(root, 'bad', build.dir);
    mkdirSync(srcBad, { recursive: true });
    writeFileSync(join(srcBad, build.binary), '#!/bin/sh\n');
    writeFileSync(join(srcBad, 'LICENSE'), 'LICENSE');
    const badArchive = join(root, 'bad.tar.gz');
    execFileSync('tar', ['-czf', badArchive, '-C', join(root, 'bad'), build.dir]);

    const badBinDir = join(root, 'out-bad', 'bin');
    expect(await unpackBlood(badArchive, build, badBinDir)).toBe(false);
    expect(existsSync(join(badBinDir, build.binary))).toBe(false);
  });
});
