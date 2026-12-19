import type { Helper } from './dictation';
import { HelperError, HelperEventKind, type HelperEvent } from './dictation-events';
import { chunkerOf, SAMPLE_RATE } from './pcm-chunker';

const WAV_HEADER_BYTES = 44;
const FMT_CHUNK_BYTES = 16;
const PCM_FORMAT = 1;
const MONO = 1;
const BITS = 16;
const SAMPLE_BYTES = BITS / 8;

export class MicDenied extends Error {}

export type AudioSource = {
  rate: number;
  start: (frames: (data: Float32Array) => void) => Promise<void>;
  stop: () => void;
};

export type LiveTakes = Map<string, () => Int16Array>;

export type CapturePort = {
  source: () => Promise<AudioSource>;
  write: (path: string, data: Buffer) => Promise<unknown>;
  live: LiveTakes;
};

export function wavOfPcm(pcm: Int16Array): Buffer {
  const data = Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  const header = Buffer.alloc(WAV_HEADER_BYTES);
  header.write('RIFF', 0);
  header.writeUInt32LE(WAV_HEADER_BYTES - 8 + data.length, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(FMT_CHUNK_BYTES, 16);
  header.writeUInt16LE(PCM_FORMAT, 20);
  header.writeUInt16LE(MONO, 22);
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * SAMPLE_BYTES, 28);
  header.writeUInt16LE(SAMPLE_BYTES, 32);
  header.writeUInt16LE(BITS, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);

  return Buffer.concat([header, data]);
}

const joined = (chunks: Int16Array[]): Int16Array => {
  const all = new Int16Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
  let at = 0;
  for (const chunk of chunks) {
    all.set(chunk, at);
    at += chunk.length;
  }

  return all;
};

export function captureSpawn(port: CapturePort) {
  return async (on: (event: HelperEvent) => void, recordTo: string): Promise<Helper> => {
    const chunks: Int16Array[] = [];
    let over = false;
    let source: AudioSource | null = null;

    const fail = (error: unknown) => {
      on({ kind: HelperEventKind.Error, code: error instanceof MicDenied ? HelperError.Denied : HelperError.NoInput });
      on({ kind: HelperEventKind.Exit });
    };

    const stop = () => {
      if (over || !source) {
        return;
      }
      over = true;
      source.stop();
      chunker.flush();
      port.live.delete(recordTo);
      void port.write(recordTo, wavOfPcm(joined(chunks))).finally(() => on({ kind: HelperEventKind.Exit }));
    };

    let chunker = chunkerOf(SAMPLE_RATE, () => undefined);

    try {
      source = await port.source();
      chunker = chunkerOf(source.rate, (pcm) => void chunks.push(pcm));
      port.live.set(recordTo, () => joined(chunks));
      let first = true;
      await source.start((data) => {
        if (over) {
          return;
        }
        if (first) {
          first = false;
          on({ kind: HelperEventKind.Ready, live: false });
        }
        on({ kind: HelperEventKind.Level, level: chunker.push(data) });
      });
    } catch (error) {
      port.live.delete(recordTo);
      source = null;
      fail(error);
    }

    return { stop };
  };
}
