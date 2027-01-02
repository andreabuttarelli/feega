import { describe, expect, it } from 'vitest';
import { DirectOutcome, allAnswered, askDirect, type StreamFetch, type StreamReply } from './direct';

const encoder = new TextEncoder();

const streamOf = (chunks: Uint8Array[], ok = true, status = 200): StreamReply => ({
  ok,
  status,
  body: new ReadableStream<Uint8Array>({
    start(controller) {
      chunks.forEach((chunk) => controller.enqueue(chunk));
      controller.close();
    }
  })
});

const sse = (event: Record<string, unknown>): string => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;

const bytes = (text: string): Uint8Array => encoder.encode(text);

describe('direct answers while the space wakes up', () => {
  it('posts the turns to the direct route with the bearer token', async () => {
    const seen: { url: string; method: string; headers: Record<string, string>; body: Record<string, unknown> }[] = [];
    const send: StreamFetch = async (url, init) => {
      seen.push({ url, method: init.method, headers: init.headers, body: JSON.parse(init.body) });

      return streamOf([bytes(sse({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'Hi' } }) + sse({ type: 'message_stop' }))]);
    };

    const result = await askDirect({
      api: { base: 'https://api.feega.app', token: 'tok-1' },
      project: 'p1',
      turns: [{ role: 'user', content: 'hello' }],
      onText: () => undefined,
      send
    });

    expect(result).toEqual({ outcome: DirectOutcome.Answered, text: 'Hi' });
    expect(seen).toHaveLength(1);
    expect(seen[0].url).toBe('https://api.feega.app/api/v1/ai/direct');
    expect(seen[0].method).toBe('POST');
    expect(seen[0].headers).toEqual({ authorization: 'Bearer tok-1', 'x-feega-project': 'p1', 'content-type': 'application/json' });
    expect(seen[0].body).toEqual({ turns: [{ role: 'user', content: 'hello' }] });
  });

  it('falls back to the messages route when the direct route is not there', async () => {
    const seen: { url: string; body: Record<string, unknown> }[] = [];
    const send: StreamFetch = async (url, init) => {
      seen.push({ url, body: JSON.parse(init.body) });
      if (seen.length === 1) {
        return streamOf([], false, 404);
      }

      return streamOf([bytes(sse({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'Hi' } }) + sse({ type: 'message_stop' }))]);
    };

    const result = await askDirect({
      api: { base: 'https://api.feega.app', token: 'tok-1' },
      project: 'p1',
      turns: [{ role: 'user', content: 'hello' }],
      onText: () => undefined,
      send
    });

    expect(result).toEqual({ outcome: DirectOutcome.Answered, text: 'Hi' });
    expect(seen).toHaveLength(2);
    expect(seen[0].url).toBe('https://api.feega.app/api/v1/ai/direct');
    expect(seen[0].body).toEqual({ turns: [{ role: 'user', content: 'hello' }] });
    expect(seen[1].url).toBe('https://api.feega.app/api/v1/ai/v1/messages');
    expect(seen[1].body).toMatchObject({
      model: 'claude-sonnet-5-6',
      max_tokens: 4096,
      stream: true,
      messages: [{ role: 'user', content: 'hello' }],
      tools: [{ name: 'start_work', input_schema: { type: 'object', properties: {} } }]
    });
  });

  it('parses events split anywhere across chunks, including inside a multibyte character', async () => {
    const full = bytes(
      sse({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'Ciao ' } }) +
        sse({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'perché 🎉' } }) +
        sse({ type: 'message_stop' })
    );
    const chunks: Uint8Array[] = [];
    for (let index = 0; index < full.length; index += 3) {
      chunks.push(full.slice(index, index + 3));
    }

    const deltas: string[] = [];
    const result = await askDirect({
      api: { base: 'https://api.feega.app', token: 'tok' },
      project: 'p1',
      turns: [{ role: 'user', content: 'hi' }],
      onText: (text) => deltas.push(text),
      send: async () => streamOf(chunks)
    });

    expect(result).toEqual({ outcome: DirectOutcome.Answered, text: 'Ciao perché 🎉' });
    expect(deltas).toEqual(['Ciao ', 'Ciao perché 🎉']);
  });

  it('returns NeedsWork when start_work is called', async () => {
    const deltas: string[] = [];
    const payload =
      sse({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'Let me' } }) +
      sse({ type: 'content_block_start', content_block: { type: 'tool_use', name: 'start_work', id: 't1', input: {} } }) +
      sse({ type: 'message_stop' });

    const result = await askDirect({
      api: { base: 'https://api.feega.app', token: 'tok' },
      project: 'p1',
      turns: [{ role: 'user', content: 'edit my page' }],
      onText: (text) => deltas.push(text),
      send: async () => streamOf([bytes(payload)])
    });

    expect(result).toEqual({ outcome: DirectOutcome.NeedsWork });
  });

  it('returns Failed on HTTP errors', async () => {
    const result = await askDirect({
      api: { base: 'https://api.feega.app', token: 'tok' },
      project: 'p1',
      turns: [{ role: 'user', content: 'hi' }],
      onText: () => undefined,
      send: async () => streamOf([], false, 402)
    });

    expect(result).toEqual({ outcome: DirectOutcome.Failed });
  });

  it('returns Failed on an SSE error event', async () => {
    const payload = sse({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'Part' } }) + sse({ type: 'error', error: { type: 'overloaded_error' } });

    const result = await askDirect({
      api: { base: 'https://api.feega.app', token: 'tok' },
      project: 'p1',
      turns: [{ role: 'user', content: 'hi' }],
      onText: () => undefined,
      send: async () => streamOf([bytes(payload)])
    });

    expect(result).toEqual({ outcome: DirectOutcome.Failed });
  });

  const open = (first: string, again?: string): StreamFetch => async () => {
    let timer: ReturnType<typeof setInterval> | undefined;

    return {
      ok: true,
      status: 200,
      body: new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(bytes(first));
          timer = again ? setInterval(() => controller.enqueue(bytes(again)), 2) : undefined;
        },
        cancel: () => clearInterval(timer)
      })
    };
  };

  it('finishes at message_stop even when the connection stays open', async () => {
    const hi = sse({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'Hi' } }) + sse({ type: 'message_stop' });
    const result = await askDirect({ api: { base: 'x', token: 't' }, project: 'p1', turns: [], onText: () => undefined, stallMs: 50, send: open(hi) });

    expect(result).toEqual({ outcome: DirectOutcome.Answered, text: 'Hi' });
  });

  it('gives up after the total time even when pings keep arriving', async () => {
    const result = await askDirect({ api: { base: 'x', token: 't' }, project: 'p1', turns: [], onText: () => undefined, totalMs: 40, send: open(': ping\n\n', ': ping\n\n') });

    expect(result).toEqual({ outcome: DirectOutcome.Failed });
  });

  it('returns Failed when the stream ends without message_stop', async () => {
    const payload = sse({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'Partial' } });

    const result = await askDirect({
      api: { base: 'https://api.feega.app', token: 'tok' },
      project: 'p1',
      turns: [{ role: 'user', content: 'hi' }],
      onText: () => undefined,
      send: async () => streamOf([bytes(payload)])
    });

    expect(result).toEqual({ outcome: DirectOutcome.Failed });
  });

  it('gives up when the answer stops arriving, so the message can still reach the agent', async () => {
    const result = await askDirect({
      api: { base: 'https://api.feega.app', token: 'tok' },
      project: 'p1',
      turns: [{ role: 'user', content: 'hi' }],
      onText: () => undefined,
      stallMs: 5,
      send: async () => ({ ok: true, status: 200, body: new ReadableStream<Uint8Array>() })
    });

    expect(result).toEqual({ outcome: DirectOutcome.Failed });
  });

  it('answers directly only when every earlier message has its answer', () => {
    const answered = { chat: null, reply: 'yes' };

    expect(allAnswered([])).toBe(true);
    expect(allAnswered([answered])).toBe(true);
    expect(allAnswered([answered, { chat: null }])).toBe(false);
    expect(allAnswered([{ chat: 'c1', reply: 'yes' }])).toBe(false);
    expect(allAnswered(Array.from({ length: 20 }, () => answered))).toBe(false);
  });
});
