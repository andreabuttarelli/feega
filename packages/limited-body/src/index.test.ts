import { describe, expect, it } from 'vitest';
import { readBodyLimited } from './index';

const encoder = new TextEncoder();

describe('readBodyLimited', () => {
  it('stops a streamed body at the limit without a content length', async () => {
    let pulls = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulls += 1;
        controller.enqueue(encoder.encode('x'.repeat(20)));
      }
    });
    const request = { headers: new Headers(), body } as unknown as Request;

    expect(await readBodyLimited(request, 100)).toBeNull();
    expect(pulls).toBeLessThan(100);
  });

  it('ignores a small declared content length when the stream is larger', async () => {
    let pulls = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulls += 1;
        controller.enqueue(encoder.encode('x'.repeat(60)));
      }
    });
    const request = { headers: new Headers({ 'content-length': '10' }), body } as unknown as Request;

    expect(await readBodyLimited(request, 100)).toBeNull();
    expect(pulls).toBeLessThan(100);
  });

  it('returns the bytes within the limit', async () => {
    const request = new Request('https://oh.test/body', { method: 'POST', body: 'hello' });

    expect(new TextDecoder().decode((await readBodyLimited(request, 100)) ?? new Uint8Array())).toBe('hello');
  });
});
