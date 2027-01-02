import { randomUUID } from 'node:crypto';
import { delimiter, join } from 'node:path';

export type TimedWord = { text: string; t: number; d: number };

export type Transcript = { text: string; segments: TimedWord[] };

export type WhisperPort = {
  home: string;
  env: Record<string, string | undefined>;
  exists: (path: string) => Promise<boolean>;
  list: (dir: string) => Promise<string[]>;
  exec: (command: string, args: string[]) => Promise<unknown>;
  read: (path: string) => Promise<string>;
  remove: (path: string) => Promise<unknown>;
};

export type Whisper = { cli: string; model: string };

const PROGRAM_NAMES = ['whisper-cli', 'whisper-cli.exe'];
const PROGRAM_PATHS = ['/opt/homebrew/bin/whisper-cli', '/usr/local/bin/whisper-cli'];
const MODEL_DIR_ENV = 'FEEGA_WHISPER_HOME';
const PROGRAMS_ENV = 'FEEGA_WHISPER_PROGRAMS';
const MODELS_DIR = ['.feega', 'whisper'];
const MODEL_ENV = 'FEEGA_WHISPER_MODEL';
const MODEL_FILE = /^ggml-.*\.bin$/;
const MODEL_RANK = ['large', 'medium', 'small', 'base', 'tiny'];
const ENGLISH_ONLY = /\.en\.bin$/;
const NON_SPEECH = /^[\[(].*[\])]$/;
const AUTO = 'auto';
const SAMPLE_RATE = '16000';

const COPY_ID_LENGTH = 8;

const clean = (text: string) => text.trim();

export function transcriptOf(output: string): Transcript {
  const rows = (JSON.parse(output) as { transcription?: { offsets: { from: number; to: number }; text: string }[] }).transcription ?? [];
  const segments = rows
    .map((row) => ({ text: clean(row.text), t: row.offsets.from, d: row.offsets.to - row.offsets.from }))
    .filter((segment) => segment.text && !NON_SPEECH.test(segment.text));

  return { text: segments.map((segment) => segment.text).join(' '), segments };
}

export async function findCli(port: WhisperPort): Promise<string | null> {
  const onPath = (port.env.PATH?.split(delimiter) ?? []).flatMap((dir) => PROGRAM_NAMES.map((name) => join(dir, name)));
  const paths = port.env[PROGRAMS_ENV]?.split(delimiter) ?? [...PROGRAM_PATHS, ...onPath];
  const programs = await Promise.all(paths.map(async (path) => ((await port.exists(path)) ? path : null)));

  return programs.find((path) => path !== null) ?? null;
}

const rankOf = (name: string) => {
  const found = MODEL_RANK.findIndex((size) => name.includes(`-${size}`));

  return found === -1 ? MODEL_RANK.length : found;
};

const byCapability = (a: string, b: string) => rankOf(a) - rankOf(b) || a.localeCompare(b);

export const modelDirOf = (port: WhisperPort) => join(port.env[MODEL_DIR_ENV] ?? port.home, ...MODELS_DIR);

export async function findModel(port: WhisperPort): Promise<string | null> {
  const dir = modelDirOf(port);
  const named = port.env[MODEL_ENV];
  const models = named ? [named] : (await port.list(dir)).filter((name) => MODEL_FILE.test(name) && !ENGLISH_ONLY.test(name)).sort(byCapability).map((name) => join(dir, name));

  return models[0] ?? null;
}

export async function findWhisper(port: WhisperPort): Promise<Whisper | null> {
  const [cli, model] = await Promise.all([findCli(port), findModel(port)]);

  return cli && model ? { cli, model } : null;
}

async function readAudio(port: WhisperPort, audio: string, offsetMs: number, language?: string): Promise<Transcript | null> {
  const found = await findWhisper(port);
  if (!found) {
    return null;
  }
  const base = `${audio.replace(/\.[^.]+$/, '')}.${randomUUID().slice(0, COPY_ID_LENGTH)}`;
  const wav = `${base}.wav`;
  const json = `${base}.json`;
  const from = offsetMs > 0 ? ['-ot', String(offsetMs)] : [];
  try {
    await port.exec('afconvert', ['-f', 'WAVE', '-d', `LEI16@${SAMPLE_RATE}`, '-c', '1', audio, wav]);
    await port.exec(found.cli, ['-m', found.model, '-f', wav, '-l', language || AUTO, ...from, '-oj', '-of', base]);

    return transcriptOf(await port.read(json));
  } finally {
    await port.remove(wav);
    await port.remove(json);
  }
}

export const transcriberOf = (port: WhisperPort) => (audio: string, language?: string): Promise<Transcript | null> => readAudio(port, audio, 0, language);

export const partialOf = (port: WhisperPort) => async (audio: string, offsetMs: number): Promise<string | null> => (await readAudio(port, audio, offsetMs))?.text ?? null;
