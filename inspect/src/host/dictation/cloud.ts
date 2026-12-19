import { EngineFailure, FailureKind } from './engine-order';
import type { Transcript } from './whisper';

enum Provider {
  OpenAi = 'openai',
  ElevenLabs = 'elevenlabs'
}

type Env = Record<string, string | undefined>;

type Words = { text: string; t: number; d: number }[];

type Shape = {
  endpoint: string;
  keyHeader: (key: string) => Record<string, string>;
  fields: (model: string | undefined) => Record<string, string>;
  read: (body: any) => Transcript;
};

export type CloudProvider = { url: string; key: string | undefined; shape: Shape; model: string | undefined };

const PROVIDER_ENV = 'FEEGA_STT_PROVIDER';
const KEY_ENV = 'FEEGA_STT_KEY';
const URL_ENV = 'FEEGA_STT_URL';
const MODEL_ENV = 'FEEGA_STT_MODEL';
const MS = 1000;
const SAMPLE_RATE = 16000;
const SAMPLE_BYTES = 2;
const WAV_HEADER_BYTES = 44;
const FORBIDDEN = new Set([401, 403]);

const ms = (seconds: number) => Math.round(seconds * MS);

const SHAPES: Record<Provider, Shape & { base: string }> = {
  [Provider.OpenAi]: {
    base: 'https://api.openai.com/v1',
    endpoint: '/audio/transcriptions',
    keyHeader: (key) => ({ Authorization: `Bearer ${key}` }),
    fields: (model) => ({ model: model ?? 'whisper-1', response_format: 'verbose_json' }),
    read: (body) => {
      const segments: Words = (body.segments ?? []).map((row: { text: string; start: number; end: number }) => ({ text: row.text.trim(), t: ms(row.start), d: ms(row.end - row.start) }));

      return { text: String(body.text ?? '').trim(), segments };
    }
  },
  [Provider.ElevenLabs]: {
    base: 'https://api.elevenlabs.io/v1',
    endpoint: '/speech-to-text',
    keyHeader: (key) => ({ 'xi-api-key': key }),
    fields: (model) => ({ model_id: model ?? 'scribe_v1' }),
    read: (body) => {
      const words = (body.words ?? []).filter((row: { type: string }) => row.type === 'word');
      const segments: Words = words.map((row: { text: string; start: number; end: number }) => ({ text: row.text, t: ms(row.start), d: ms(row.end - row.start) }));

      return { text: String(body.text ?? '').trim(), segments };
    }
  }
};

export function cloudProviderOf(env: Env): CloudProvider | null {
  const name = (env[PROVIDER_ENV] ?? Provider.OpenAi) as Provider;
  const shape = SHAPES[name];
  const key = env[KEY_ENV];
  const base = env[URL_ENV]?.replace(/\/$/, '');
  if (!shape || (!key && !base)) {
    return null;
  }

  return { url: `${base ?? shape.base}${shape.endpoint}`, key, shape, model: env[MODEL_ENV] };
}

export function wavOfPcm(pcm: Int16Array): Buffer {
  const data = pcm.length * SAMPLE_BYTES;
  const wav = Buffer.alloc(WAV_HEADER_BYTES + data);
  wav.write('RIFF', 0, 'ascii');
  wav.writeUInt32LE(WAV_HEADER_BYTES - 8 + data, 4);
  wav.write('WAVEfmt ', 8, 'ascii');
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(SAMPLE_RATE, 24);
  wav.writeUInt32LE(SAMPLE_RATE * SAMPLE_BYTES, 28);
  wav.writeUInt16LE(SAMPLE_BYTES, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36, 'ascii');
  wav.writeUInt32LE(data, 40);
  Buffer.from(pcm.buffer, pcm.byteOffset, data).copy(wav, WAV_HEADER_BYTES);

  return wav;
}

export type CloudPort = {
  provider: CloudProvider;
  readPcm: (audio: string) => Promise<Int16Array>;
  fetch: (url: string, init: RequestInit) => Promise<Response>;
};

export const cloudOf = (port: CloudPort) => async (audio: string): Promise<Transcript> => {
  const { provider } = port;
  const form = new FormData();
  Object.entries(provider.shape.fields(provider.model)).forEach(([name, value]) => form.set(name, value));
  form.set('file', new Blob([new Uint8Array(wavOfPcm(await port.readPcm(audio)))], { type: 'audio/wav' }), 'audio.wav');
  const headers = provider.key ? provider.shape.keyHeader(provider.key) : {};
  const reply = await port.fetch(provider.url, { method: 'POST', headers, body: form }).catch((error: Error) => {
    throw new EngineFailure(FailureKind.Service, `Cloud speech: ${error.message}`);
  });
  if (!reply.ok) {
    throw new EngineFailure(FORBIDDEN.has(reply.status) ? FailureKind.Permission : FailureKind.Service, `Cloud speech: HTTP ${reply.status}`);
  }

  return provider.shape.read(await reply.json());
};
