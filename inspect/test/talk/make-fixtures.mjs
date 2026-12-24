import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { UTTERANCES } from './utterances.mjs';
import { JUDGE_LOUD_ROOMS, JUDGE_UTTERANCES } from './utterances-judge.mjs';

const RATE = 16_000;
const LEAD_MS = 1000;
const TAIL_MS = 7000;
const QUIET_ROOM_RMS = 0.012;
const LOUD_ROOM_RMS = 0.04;
const LOUD_ROOMS = new Set(['en-04-um-then-pause', 'it-12-title', 'en-10-long-list']);
const VOICE_WINDOW_MS = 20;
const VOICE_RMS = 0.01;
const WAV_HEADER_BYTES = 44;
const INT16_MAX = 32767;
const MS = 1000;

function seeded(seed) {
  let state = seed;

  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;

    return state / 4294967296;
  };
}

function roomNoise(samples, rms, seed) {
  const random = seeded(seed);
  const out = new Float32Array(samples);
  let low = 0;
  for (let i = 0; i < samples; i += 1) {
    const white = random() * 2 - 1;
    low += (white - low) * 0.08;
    out[i] = low;
  }
  const power = Math.sqrt(out.reduce((sum, value) => sum + value * value, 0) / samples);

  return out.map((value) => (value / power) * rms);
}

const pcmOf = (wav) => new Int16Array(wav.buffer.slice(wav.byteOffset + WAV_HEADER_BYTES, wav.byteOffset + wav.length - ((wav.length - WAV_HEADER_BYTES) % 2)));

function wavOf(floats) {
  const data = Buffer.alloc(floats.length * 2);
  floats.forEach((value, index) => data.writeInt16LE(Math.max(-INT16_MAX, Math.min(INT16_MAX, Math.round(value * INT16_MAX))), index * 2));
  const header = Buffer.alloc(WAV_HEADER_BYTES);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);

  return Buffer.concat([header, data]);
}

function lastVoiceMs(speech) {
  const window = (RATE * VOICE_WINDOW_MS) / MS;
  for (let end = speech.length; end > window; end -= window) {
    let sum = 0;
    for (let i = end - window; i < end; i += 1) {
      sum += speech[i] * speech[i];
    }
    if (Math.sqrt(sum / window) > VOICE_RMS) {
      return Math.round((end / RATE) * MS);
    }
  }

  return 0;
}

export function makeFixtures(dir, utterances = UTTERANCES, louds = LOUD_ROOMS) {
  mkdirSync(dir, { recursive: true });
  const manifest = utterances.map((utterance, index) => {
    const aiff = join(dir, `${utterance.id}.aiff`);
    const clean = join(dir, `${utterance.id}.clean.wav`);
    execFileSync('say', ['-v', utterance.voice, '-o', aiff, utterance.script]);
    execFileSync('afconvert', ['-f', 'WAVE', '-d', `LEI16@${RATE}`, '-c', '1', aiff, clean]);
    const speech = Float32Array.from(pcmOf(readFileSync(clean)), (value) => value / INT16_MAX);
    const lead = (RATE * LEAD_MS) / MS;
    const tail = (RATE * TAIL_MS) / MS;
    const total = lead + speech.length + tail;
    const noise = roomNoise(total, louds.has(utterance.id) ? LOUD_ROOM_RMS : QUIET_ROOM_RMS, index + 7);
    const mixed = noise.map((value, i) => value + (i >= lead && i < lead + speech.length ? speech[i - lead] : 0));
    writeFileSync(join(dir, `${utterance.id}.wav`), wavOf(mixed));
    rmSync(aiff);
    rmSync(clean);

    return { ...utterance, file: join(dir, `${utterance.id}.wav`), speechEndMs: LEAD_MS + lastVoiceMs(speech), loudRoom: louds.has(utterance.id) };
  });
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));

  return manifest;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const judge = process.argv[3] === 'judge';
  console.log(`${makeFixtures(process.argv[2], judge ? JUDGE_UTTERANCES : UTTERANCES, judge ? JUDGE_LOUD_ROOMS : LOUD_ROOMS).length} files in ${process.argv[2]}`);
}
