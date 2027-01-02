import { describe, expect, it } from 'vitest';
import { readJsonLimited } from './body';

const encoder = new TextEncoder();

describe('readJsonLimited', () => {
  it('returns the parsed body within the limit', async () => {
    const request = new Request('https://oh.test/ask', { method: 'POST', body: JSON.stringify({ ok: true }) });

    expect(await readJsonLimited(request, 1024)).toEqual({ ok: true, body: { ok: true } });
  });

  it('refuses a declared or actual oversized body without parsing it', async () => {
    const declared = { headers: new Headers({ 'content-length': '200' }), arrayBuffer: async () => new ArrayBuffer(0) } as unknown as Request;
    const actual = new Request('https://oh.test/ask', { method: 'POST', body: encoder.encode('x'.repeat(200)) });

    expect(await readJsonLimited(declared, 100)).toEqual({ ok: false, tooLarge: true });
    expect(await readJsonLimited(actual, 100)).toEqual({ ok: false, tooLarge: true });
  });

  it('stops a streamed body at the limit without a content length', async () => {
    let pulls = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulls += 1;
        controller.enqueue(encoder.encode('x'.repeat(20)));
      }
    });
    const request = { headers: new Headers(), body } as unknown as Request;

    expect(await readJsonLimited(request, 100)).toEqual({ ok: false, tooLarge: true });
    expect(pulls).toBeLessThan(100);
  });

  it('ignores a small declared content length when the stream is larger', async () => {
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(encoder.encode('x'.repeat(60)));
      }
    });
    const request = { headers: new Headers({ 'content-length': '10' }), body } as unknown as Request;

    expect(await readJsonLimited(request, 100)).toEqual({ ok: false, tooLarge: true });
  });

  it('reports invalid json without throwing', async () => {
    const request = new Request('https://oh.test/ask', { method: 'POST', body: 'nope' });

    expect(await readJsonLimited(request, 1024)).toEqual({ ok: false, tooLarge: false });
  });
});
