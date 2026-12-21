import { describe, expect, it } from 'vitest';
import { webpEncoder, type EncodeWorker } from './webp-encoder';

const PNG = 'data:image/png;base64,AAAA';
const WEBP = 'data:image/webp;base64,BBBB';

function fakeWorker(reply: (id: number) => { url?: string; error?: boolean }) {
  const worker: EncodeWorker & { sent: number[] } = {
    sent: [],
    onmessage: null,
    onerror: null,
    postMessage(message) {
      worker.sent.push(message.id);
      queueMicrotask(() => worker.onmessage?.({ data: { id: message.id, ...reply(message.id) } }));
    }
  };

  return worker;
}

const bitmapOf = async () => ({ close: () => undefined }) as unknown as ImageBitmap;

describe('webp encoding of a card picture', () => {
  it('encodes in the worker and answers with its picture', async () => {
    const worker = fakeWorker(() => ({ url: WEBP }));
    const webp = webpEncoder({ worker: () => worker, decode: bitmapOf, fallback: async () => 'main' });

    expect(await webp(PNG)).toBe(WEBP);
    expect(worker.sent).toEqual([1]);
  });

  it('answers each request with its own picture when several are in flight', async () => {
    const worker = fakeWorker((id) => ({ url: `${WEBP}${id}` }));
    const webp = webpEncoder({ worker: () => worker, decode: bitmapOf, fallback: async () => 'main' });

    expect(await Promise.all([webp(PNG), webp(PNG), webp(PNG)])).toEqual([`${WEBP}1`, `${WEBP}2`, `${WEBP}3`]);
  });

  it('keeps the png when the worker cannot encode', async () => {
    const worker = fakeWorker(() => ({ error: true }));
    const webp = webpEncoder({ worker: () => worker, decode: bitmapOf, fallback: async () => 'main' });

    expect(await webp(PNG)).toBe(PNG);
  });

  it('keeps the png when the picture does not decode', async () => {
    const worker = fakeWorker(() => ({ url: WEBP }));
    const webp = webpEncoder({
      worker: () => worker,
      decode: async () => {
        throw new Error('bad picture');
      },
      fallback: async () => 'main'
    });

    expect(await webp(PNG)).toBe(PNG);
  });

  it('encodes on the main thread where there is no worker', async () => {
    const webp = webpEncoder({ worker: () => null, decode: bitmapOf, fallback: async () => 'main' });

    expect(await webp(PNG)).toBe('main');
  });

  it('answers the waiting requests with the png when the worker dies', async () => {
    const worker: EncodeWorker = { onmessage: null, onerror: null, postMessage: () => queueMicrotask(() => worker.onerror?.()) };
    const webp = webpEncoder({ worker: () => worker, decode: bitmapOf, fallback: async () => 'main' });

    expect(await webp(PNG)).toBe(PNG);
  });
});
