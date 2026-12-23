import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAX_FILE_BYTES, PenpotFailure, penpotFile } from './client';

const LINK = { base: 'https://design.penpot.app', fileId: '22222222-2222-4222-8222-222222222222' };
const QUARTER = MAX_FILE_BYTES / 4;
const CHUNK = new TextEncoder().encode(`"${'a'.repeat(QUARTER - 2)}"`);
const MOST_CHUNKS_READ = 8;

function answering(body: ReadableStream<Uint8Array> | string, headers: Record<string, string> = {}) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { headers: { 'content-type': 'application/json', ...headers } })));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('penpotFile', () => {
  it('reads a file under the cap', async () => {
    answering('{"id":"x"}');

    expect(await penpotFile(LINK, 'k')).toEqual({ id: 'x' });
  });

  it('refuses a file that announces more than the cap', async () => {
    answering('{}', { 'content-length': String(MAX_FILE_BYTES + 1) });

    await expect(penpotFile(LINK, 'k')).rejects.toMatchObject({ failure: PenpotFailure.TooLarge });
  });

  it('stops reading a body that grows past the cap without announcing it', async () => {
    let chunks = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        chunks += 1;
        controller.enqueue(CHUNK);
      }
    });
    answering(body);

    await expect(penpotFile(LINK, 'k')).rejects.toMatchObject({ failure: PenpotFailure.TooLarge });
    expect(chunks).toBeLessThanOrEqual(MOST_CHUNKS_READ);
  });
});
