import { describe, expect, it } from 'vitest';
import { FailureKind } from './engine-order';
import { cloudOf, cloudProviderOf, wavOfPcm } from './cloud';

const env = (values: Record<string, string>) => values;

describe('which provider is configured', () => {
  it('is none without a key or a URL', () => {
    expect(cloudProviderOf(env({}))).toBeNull();
  });

  it('is OpenAI-compatible with a key', () => {
    expect(cloudProviderOf(env({ FEEGA_STT_PROVIDER: 'openai', FEEGA_STT_KEY: 'k' }))).toMatchObject({ url: 'https://api.openai.com/v1/audio/transcriptions' });
  });

  it('is a self-hosted Whisper with just a URL', () => {
    expect(cloudProviderOf(env({ FEEGA_STT_PROVIDER: 'openai', FEEGA_STT_URL: 'http://localhost:9000/v1' }))).toMatchObject({ url: 'http://localhost:9000/v1/audio/transcriptions' });
  });

  it('is ElevenLabs with its own key header', () => {
    expect(cloudProviderOf(env({ FEEGA_STT_PROVIDER: 'elevenlabs', FEEGA_STT_KEY: 'k' }))).toMatchObject({ url: 'https://api.elevenlabs.io/v1/speech-to-text' });
  });
});

describe('sending the audio', () => {
  const pcm = new Int16Array([1, 2, 3, 4]);

  function rig(reply: { status: number; body: unknown }, provider: Record<string, string>) {
    const sent: { url: string; init: RequestInit }[] = [];
    const run = cloudOf({
      provider: cloudProviderOf(provider)!,
      readPcm: async () => pcm,
      fetch: async (url, init) => (sent.push({ url: String(url), init: init! }), new Response(JSON.stringify(reply.body), { status: reply.status }))
    });

    return { run, sent };
  }

  it('posts a wav to an OpenAI-compatible endpoint and reads timed words', async () => {
    const t = rig({ status: 200, body: { text: ' make it bigger', segments: [{ text: ' make it bigger', start: 0.5, end: 2 }] } }, { FEEGA_STT_PROVIDER: 'openai', FEEGA_STT_KEY: 'sk' });

    expect(await t.run('/p/audio.caf')).toEqual({ text: 'make it bigger', segments: [{ text: 'make it bigger', t: 500, d: 1500 }] });
    expect(t.sent[0].init.headers).toMatchObject({ Authorization: 'Bearer sk' });
  });

  it('reads ElevenLabs words', async () => {
    const t = rig({ status: 200, body: { text: 'make it', words: [{ text: 'make', start: 0, end: 0.4, type: 'word' }, { text: ' ', start: 0.4, end: 0.5, type: 'spacing' }, { text: 'it', start: 0.5, end: 0.8, type: 'word' }] } }, { FEEGA_STT_PROVIDER: 'elevenlabs', FEEGA_STT_KEY: 'xi' });

    expect(await t.run('/p/audio.caf')).toEqual({ text: 'make it', segments: [{ text: 'make', t: 0, d: 400 }, { text: 'it', t: 500, d: 300 }] });
    expect(t.sent[0].init.headers).toMatchObject({ 'xi-api-key': 'xi' });
  });

  it('a rejected key is a permission problem, so the audio goes nowhere else', async () => {
    const t = rig({ status: 401, body: {} }, { FEEGA_STT_PROVIDER: 'openai', FEEGA_STT_KEY: 'bad' });

    await expect(t.run('/p/audio.caf')).rejects.toMatchObject({ kind: FailureKind.Permission });
  });

  it('a server error is a service failure', async () => {
    const t = rig({ status: 503, body: {} }, { FEEGA_STT_PROVIDER: 'openai', FEEGA_STT_KEY: 'k' });

    await expect(t.run('/p/audio.caf')).rejects.toMatchObject({ kind: FailureKind.Service });
  });
});

describe('the wav it uploads', () => {
  it('is 16 kHz mono 16-bit with the samples after a 44 byte header', () => {
    const wav = wavOfPcm(new Int16Array([7, -7]));

    expect(wav.toString('ascii', 0, 4)).toBe('RIFF');
    expect(wav.readUInt32LE(24)).toBe(16000);
    expect(wav.length).toBe(48);
    expect(wav.readInt16LE(44)).toBe(7);
  });
});
