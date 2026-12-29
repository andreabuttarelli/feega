import { describe, expect, it } from 'vitest';
import { metered, type Metered, type MeterHooks } from './usage-meter';

const enc = new TextEncoder();

const stream = (chunks: string[], close = true) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      chunks.forEach((chunk) => controller.enqueue(enc.encode(chunk)));
      if (close) {
        controller.close();
      }
    }
  });

const sse = (event: string, data: unknown) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

const MODEL = 'claude-sonnet-5-6';
const SEEN: Metered = { model: MODEL, usage: { input: 12, output: 34, cacheRead: 5, cacheWrite5m: 6, cacheWrite1h: 0 } };

const hooks = () => {
  const done: Metered[] = [];
  const cut: (Metered | null)[] = [];
  const progress: Metered[] = [];
  const on: MeterHooks = { done: (m) => done.push(m), cut: (m) => cut.push(m), progress: (m) => progress.push(m) };

  return { done, cut, progress, on };
};

const start = (usage: object) => sse('message_start', { type: 'message_start', message: { model: MODEL, usage } });

const text = (value: string) => sse('content_block_delta', { type: 'content_block_delta', delta: { type: 'text_delta', text: value } });

const SSE_HEADERS = { 'content-type': 'text/event-stream' };

describe('usage meter', () => {
  it('reports the usage of a JSON reply and returns the body untouched', async () => {
    const body = JSON.stringify({ model: MODEL, usage: { input_tokens: 12, output_tokens: 34, cache_read_input_tokens: 5, cache_creation_input_tokens: 6 } });
    const h = hooks();

    const reply = await metered(new Response(body, { headers: { 'content-type': 'application/json' } }), h.on);

    expect(await reply.text()).toBe(body);
    expect(h.done).toEqual([SEEN]);
  });

  it('keeps the 5 minute and the 1 hour cache writes apart', async () => {
    const body = JSON.stringify({ model: MODEL, usage: { input_tokens: 1, output_tokens: 2, cache_creation_input_tokens: 30, cache_creation: { ephemeral_5m_input_tokens: 10, ephemeral_1h_input_tokens: 20 } } });
    const h = hooks();

    await (await metered(new Response(body, { headers: { 'content-type': 'application/json' } }), h.on)).text();

    expect(h.done[0].usage).toMatchObject({ cacheWrite5m: 10, cacheWrite1h: 20 });
  });

  it('reports the usage of a stream even when a chunk splits an event in two', async () => {
    const first = start({ input_tokens: 12, output_tokens: 1, cache_read_input_tokens: 5, cache_creation_input_tokens: 6 });
    const delta = sse('message_delta', { type: 'message_delta', usage: { output_tokens: 34 } });
    const cut = Math.floor(delta.length / 2);
    const h = hooks();

    const reply = await metered(new Response(stream([first, delta.slice(0, cut), delta.slice(cut)]), { headers: SSE_HEADERS }), h.on);

    expect(await reply.text()).toBe(first + delta);
    expect(h.done).toEqual([SEEN]);
    expect(h.cut).toEqual([]);
  });

  it('bills the input and cache writes the gateway only sends in message_delta', async () => {
    const first = start({ input_tokens: 0, output_tokens: 0 });
    const delta = sse('message_delta', { type: 'message_delta', usage: { input_tokens: 12, output_tokens: 34, cache_read_input_tokens: 5, cache_creation_input_tokens: 6 } });
    const h = hooks();

    await (await metered(new Response(stream([first, delta]), { headers: SSE_HEADERS }), h.on)).text();

    expect(h.done).toEqual([SEEN]);
  });

  it('reports what the gateway says the call cost, surcharge included', async () => {
    const first = start({ input_tokens: 12, output_tokens: 0, cache_read_input_tokens: 5, cache_creation_input_tokens: 6 });
    const delta = sse('message_delta', { type: 'message_delta', usage: { output_tokens: 34 }, provider_metadata: { gateway: { cost: '0.001', gatewayCost: '0.0011' } } });
    const h = hooks();

    await (await metered(new Response(stream([first, delta]), { headers: SSE_HEADERS }), h.on)).text();

    expect(h.done).toEqual([{ ...SEEN, costUsd: 0.0011 }]);
  });

  it('reports nothing for a failed reply', async () => {
    const h = hooks();

    const reply = await metered(new Response('{"type":"error"}', { status: 529, headers: { 'content-type': 'application/json' } }), h.on);
    await reply.text();

    expect(h.done).toEqual([]);
    expect(h.cut).toEqual([]);
  });

  it('prices a stream the client cut: real input, output estimated from what was streamed', async () => {
    const chars = 300;
    const upstream = stream([start({ input_tokens: 12, output_tokens: 1 }), text('x'.repeat(chars))], false);
    const h = hooks();

    const reply = await metered(new Response(upstream, { headers: SSE_HEADERS }), h.on);
    const reader = reply.body!.getReader();
    await reader.read();
    await reader.read();
    await reader.cancel();

    expect(h.done).toEqual([]);
    expect(h.cut).toEqual([{ model: MODEL, usage: { input: 12, output: 100, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0 } }]);
  });

  it('stops reading the upstream when the client cuts', async () => {
    let cancelled = false;
    const upstream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(enc.encode(start({ input_tokens: 1 })));
      },
      cancel() {
        cancelled = true;
      }
    });
    const h = hooks();

    const reply = await metered(new Response(upstream, { headers: SSE_HEADERS }), h.on);
    const reader = reply.body!.getReader();
    await reader.read();
    await reader.cancel();

    expect(cancelled).toBe(true);
  });

  it('reports a cut with no message start as nothing to charge', async () => {
    const h = hooks();

    const reply = await metered(new Response(stream([text('hi')], false), { headers: SSE_HEADERS }), h.on);
    const reader = reply.body!.getReader();
    await reader.read();
    await reader.cancel();

    expect(h.cut).toEqual([null]);
  });

  it('prices a stream that broke halfway as a cut one', async () => {
    const upstream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(enc.encode(start({ input_tokens: 7 })));
      },
      pull(controller) {
        controller.error(new Error('socket closed'));
      }
    });
    const h = hooks();

    const reply = await metered(new Response(upstream, { headers: SSE_HEADERS }), h.on);
    await reply.text().catch(() => undefined);

    expect(h.cut).toHaveLength(1);
    expect(h.cut[0]?.usage.input).toBe(7);
  });

  it('reports what has streamed so far, before the reply ends', async () => {
    const h = hooks();

    const reply = await metered(new Response(stream([start({ input_tokens: 12, output_tokens: 1 }), text('abcdef'), text('abcdef')]), { headers: SSE_HEADERS }), h.on);
    await reply.text();

    expect(h.progress.map((seen) => seen.usage.output)).toEqual([1, 2, 4]);
    expect(h.progress.every((seen) => seen.usage.input === 12)).toBe(true);
  });
});
