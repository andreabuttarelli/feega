import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { diffPixels, type Raster } from './pixel-diff';
import { pixelDiffer, type DiffReply, type DiffRequest, type DiffWorker } from './pixel-differ';

const picture = (value: number): Raster => ({ width: 2, height: 1, data: new Uint8ClampedArray([value, 0, 0, 255, value, 0, 0, 255]) });

type Fake = DiffWorker & { sent: DiffRequest[]; reply: (message: DiffReply) => void; crash: () => void };

function fakeWorker(autoAnswer: boolean, announce = true): Fake {
  const worker: Fake = {
    sent: [],
    onmessage: null,
    onerror: null,
    postMessage(sent, transfer) {
      const message = structuredClone(sent, { transfer });
      worker.sent.push(message);
      if (!autoAnswer) {
        return;
      }
      const answer = diffPixels(
        { width: message.before.width, height: message.before.height, data: new Uint8ClampedArray(message.before.buffer) },
        { width: message.after.width, height: message.after.height, data: new Uint8ClampedArray(message.after.buffer) }
      );
      queueMicrotask(() => worker.reply({ id: message.id, width: answer.overlay.width, height: answer.overlay.height, buffer: answer.overlay.data.buffer as ArrayBuffer, changed: answer.changed, share: answer.share }));
    },
    reply: (message) => worker.onmessage?.({ data: message }),
    crash: () => worker.onerror?.()
  };
  if (announce) {
    queueMicrotask(() => worker.reply({ ready: true }));
  }

  return worker;
}

const mainThread = vi.fn(diffPixels);

beforeEach(() => {
  mainThread.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('pixel diff off the main thread', () => {
  it('computes in the worker and hands the buffers over', async () => {
    const worker = fakeWorker(true);
    const differ = pixelDiffer({ worker: () => worker, inline: mainThread });
    const before = picture(10);

    const found = await differ(before, picture(200));

    expect(found?.changed).toBe(2);
    expect(worker.sent).toHaveLength(1);
    expect(mainThread).not.toHaveBeenCalled();
    expect(before.data.byteLength).toBe(0);
  });

  it('gives the same result as the main thread function', async () => {
    const differ = pixelDiffer({ worker: () => fakeWorker(true), inline: mainThread });

    const found = await differ(picture(10), picture(12));

    expect(found).toEqual(diffPixels(picture(10), picture(12)));
  });

  it('drops the answer of a request that a newer one replaced', async () => {
    const worker = fakeWorker(false);
    const differ = pixelDiffer({ worker: () => worker, inline: mainThread });

    const first = differ(picture(10), picture(200));
    const second = differ(picture(10), picture(10));
    await vi.waitFor(() => expect(worker.sent).toHaveLength(2));
    const [one, two] = worker.sent;
    const answer = (request: DiffRequest, changed: number): DiffReply => ({ id: request.id, width: 2, height: 1, buffer: new ArrayBuffer(8), changed, share: 0 });
    worker.reply(answer(two, 0));
    worker.reply(answer(one, 2));

    expect(await first).toBeNull();
    expect((await second)?.changed).toBe(0);
  });

  it('runs on the main thread when no worker can start', async () => {
    const differ = pixelDiffer({ worker: () => null, inline: mainThread });

    const found = await differ(picture(10), picture(200));

    expect(found?.changed).toBe(2);
    expect(mainThread).toHaveBeenCalledTimes(1);
  });

  it('runs on the main thread when starting the worker throws', async () => {
    const differ = pixelDiffer({
      worker: () => {
        throw new Error('blocked by the page policy');
      },
      inline: mainThread
    });

    expect((await differ(picture(10), picture(200)))?.changed).toBe(2);
    expect(mainThread).toHaveBeenCalledTimes(1);
  });

  it('runs on the main thread when the worker fails to load', async () => {
    const worker = fakeWorker(true, false);
    queueMicrotask(() => worker.crash());
    const differ = pixelDiffer({ worker: () => worker, inline: mainThread });

    const found = await differ(picture(10), picture(200));

    expect(found?.changed).toBe(2);
    expect(worker.sent).toHaveLength(0);
  });

  it('runs on the main thread when the worker never says it is ready', async () => {
    vi.useFakeTimers();
    const worker = fakeWorker(true, false);
    const differ = pixelDiffer({ worker: () => worker, inline: mainThread });

    const pending = differ(picture(10), picture(200));
    await vi.advanceTimersByTimeAsync(5000);

    expect((await pending)?.changed).toBe(2);
    expect(worker.sent).toHaveLength(0);
  });

  it('keeps the main thread path after the worker dies mid-run', async () => {
    const worker = fakeWorker(false);
    const differ = pixelDiffer({ worker: () => worker, inline: mainThread });

    const lost = differ(picture(10), picture(200));
    await vi.waitFor(() => expect(worker.sent).toHaveLength(1));
    worker.crash();

    expect(await lost).toBeNull();
    expect((await differ(picture(10), picture(200)))?.changed).toBe(2);
    expect(mainThread).toHaveBeenCalledTimes(1);
  });

  it('copies a view that does not own its whole buffer instead of detaching a neighbour', async () => {
    const worker = fakeWorker(true);
    const differ = pixelDiffer({ worker: () => worker, inline: mainThread });
    const shared = new Uint8ClampedArray(16);
    shared.set([10, 0, 0, 255, 10, 0, 0, 255], 8);
    const view = new Uint8ClampedArray(shared.buffer, 8, 8);

    const found = await differ({ width: 2, height: 1, data: view }, picture(200));

    expect(found?.changed).toBe(2);
    expect(shared.buffer.byteLength).toBe(16);
  });
});
