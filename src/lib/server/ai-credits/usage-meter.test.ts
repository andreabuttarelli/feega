import { describe, expect, it } from 'vitest';
import { metered, type Metered } from './usage-meter';

const enc = new TextEncoder();

const stream = (chunks: string[]) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      chunks.forEach((chunk) => controller.enqueue(enc.encode(chunk)));
      controller.close();
    }
  });

const sse = (event: string, data: unknown) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

const SEEN: Metered = { model: 'claude-sonnet-4-5', usage: { input: 12, output: 34, cacheRead: 5, cacheWrite: 6 } };

describe('usage meter', () => {
  it('reports the usage of a JSON reply and returns the body untouched', async () => {
    const body = JSON.stringify({ model: SEEN.model, usage: { input_tokens: 12, output_tokens: 34, cache_read_input_tokens: 5, cache_creation_input_tokens: 6 } });
    const seen: Metered[] = [];

    const reply = await metered(new Response(body, { headers: { 'content-type': 'application/json' } }), (m) => seen.push(m));

    expect(await reply.text()).toBe(body);
    expect(seen).toEqual([SEEN]);
  });

  it('reports the usage of a stream even when a chunk splits an event in two', async () => {
    const start = sse('message_start', { type: 'message_start', message: { model: SEEN.model, usage: { input_tokens: 12, output_tokens: 1, cache_read_input_tokens: 5, cache_creation_input_tokens: 6 } } });
    const delta = sse('message_delta', { type: 'message_delta', usage: { output_tokens: 34 } });
    const cut = Math.floor(delta.length / 2);
    const seen: Metered[] = [];

    const reply = await metered(new Response(stream([start, delta.slice(0, cut), delta.slice(cut)]), { headers: { 'content-type': 'text/event-stream' } }), (m) => seen.push(m));

    expect(await reply.text()).toBe(start + delta);
    expect(seen).toEqual([SEEN]);
  });

  it('reports nothing for a failed reply', async () => {
    const seen: Metered[] = [];

    const reply = await metered(new Response('{"type":"error"}', { status: 529, headers: { 'content-type': 'application/json' } }), (m) => seen.push(m));
    await reply.text();

    expect(seen).toEqual([]);
  });

  it('still reports what a cut-off stream already used', async () => {
    const start = sse('message_start', { type: 'message_start', message: { model: SEEN.model, usage: { input_tokens: 12, output_tokens: 1 } } });
    const seen: Metered[] = [];

    const reply = await metered(new Response(stream([start]), { headers: { 'content-type': 'text/event-stream' } }), (m) => seen.push(m));
    await reply.text();

    expect(seen).toEqual([{ model: SEEN.model, usage: { input: 12, output: 1, cacheRead: 0, cacheWrite: 0 } }]);
  });
});
