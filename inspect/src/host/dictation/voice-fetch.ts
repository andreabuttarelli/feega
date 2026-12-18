import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, rename } from 'node:fs/promises';
import { dirname } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { Fetched, VoiceModel } from './voice-setup';

const WHISPER_CPP_REVISION = '5359861c739e955e79d9a303bcbc70fb988958b1';

export const VOICE_MODEL: VoiceModel = {
  url: `https://huggingface.co/ggerganov/whisper.cpp/resolve/${WHISPER_CPP_REVISION}/ggml-base.bin`,
  file: 'ggml-base.bin',
  bytes: 147951465,
  sha256: '60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe'
};

export async function fetchTo(url: string, to: string, onBytes: (received: number) => void): Promise<Fetched> {
  const response = await fetch(url);
  if (!response.ok || !response.body) {
    throw new Error(`download answered ${response.status}`);
  }
  await mkdir(dirname(to), { recursive: true });
  const hash = createHash('sha256');
  let bytes = 0;
  const counted = Readable.fromWeb(response.body as never).on('data', (chunk: Buffer) => {
    hash.update(chunk);
    bytes += chunk.length;
    onBytes(bytes);
  });
  await pipeline(counted, createWriteStream(to));

  return { bytes, sha256: hash.digest('hex') };
}

export const place = (from: string, to: string) => rename(from, to);
