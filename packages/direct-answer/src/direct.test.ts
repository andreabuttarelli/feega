import { describe, expect, it } from 'vitest';
import {
  DIRECT_MAX_TOKENS,
  DIRECT_MODEL,
  DirectOutcome,
  WORK_TOOL,
  askDirect,
  directBody,
  type StreamFetch,
  type StreamReply
} from './direct';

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

describe('direct-answer package', () => {
  it('builds the fixed Anthropic request body', () => {
    const parsed = JSON.parse(directBody([{ role: 'user', content: 'hi' }]));

    expect(parsed).toMatchObject({
      model: DIRECT_MODEL,
      max_tokens: DIRECT_MAX_TOKENS,
      stream: true,
      tools: [{ name: WORK_TOOL, input_schema: { type: 'object', properties: {} } }],
      messages: [{ role: 'user', content: 'hi' }]
    });
    expect(typeof parsed.system).toBe('string');
  });

  it('keeps user content blocks in the body', () => {
    const content = [{ type: 'text' as const, text: 'look' }, { type: 'image' as const, source: { type: 'base64' as const, media_type: 'image/png', data: 'AAAA' } }];
    const parsed = JSON.parse(directBody([{ role: 'user', content }]));

    expect(parsed.messages).toEqual([{ role: 'user', content }]);
  });

  it('streams text deltas and returns Answered on message_stop', async () => {
    const deltas: string[] = [];
    const send: StreamFetch = async () =>
      streamOf([
        bytes(
          sse({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'One ' } }) +
            sse({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'two' } }) +
            sse({ type: 'message_stop' })
        )
      ]);

    const result = await askDirect({
      url: 'https://example.test/ask',
      body: JSON.stringify({ turns: [{ role: 'user', content: 'count' }] }),
      onText: (text) => deltas.push(text),
      send
    });

    expect(result).toEqual({ outcome: DirectOutcome.Answered, text: 'One two' });
    expect(deltas).toEqual(['One ', 'One two']);
  });

  it('returns Failed immediately when aborted before or during a stream', async () => {
    const controller = new AbortController();
    controller.abort();

    const result = await askDirect({
      url: 'https://example.test/ask',
      body: '{}',
      signal: controller.signal,
      onText: () => undefined,
      send: async () => streamOf([])
    });

    expect(result).toEqual({ outcome: DirectOutcome.Failed });
  });
});
