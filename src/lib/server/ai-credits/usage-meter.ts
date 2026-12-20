import type { TokenUsage } from './model-prices';

export type Metered = { model: string; usage: TokenUsage };

type OnUsage = (seen: Metered) => unknown;

type RawUsage = { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number };

type StreamEvent = { type?: string; message?: { model?: string; usage?: RawUsage }; usage?: RawUsage };

const STREAM_TYPE = 'text/event-stream';
const DATA_PREFIX = 'data:';
const EVENT_BREAK = '\n\n';
const DROPPED_HEADERS = ['content-length', 'content-encoding', 'transfer-encoding'];

const usageOf = (raw: RawUsage = {}): TokenUsage => ({
  input: raw.input_tokens ?? 0,
  output: raw.output_tokens ?? 0,
  cacheRead: raw.cache_read_input_tokens ?? 0,
  cacheWrite: raw.cache_creation_input_tokens ?? 0
});

const passedOn = (reply: Response): Headers => {
  const headers = new Headers(reply.headers);
  DROPPED_HEADERS.forEach((name) => headers.delete(name));

  return headers;
};

const eventsIn = (block: string): StreamEvent[] =>
  block
    .split('\n')
    .filter((line) => line.startsWith(DATA_PREFIX))
    .flatMap((line) => {
      try {
        return [JSON.parse(line.slice(DATA_PREFIX.length)) as StreamEvent];
      } catch {
        return [];
      }
    });

const bodyOf = (text: string): { model?: string; usage?: RawUsage } => {
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
};

async function meterJson(reply: Response, onUsage: OnUsage): Promise<Response> {
  const text = await reply.text();
  const body = bodyOf(text);
  if (body.model && body.usage) {
    await onUsage({ model: body.model, usage: usageOf(body.usage) });
  }

  return new Response(text, { status: reply.status, headers: passedOn(reply) });
}

function meterStream(reply: Response, onUsage: OnUsage): Response {
  const decoder = new TextDecoder();
  let pending = '';
  let model = '';
  let usage: TokenUsage | null = null;

  const read = (event: StreamEvent) => {
    if (event.type === 'message_start' && event.message) {
      model = event.message.model ?? '';
      usage = usageOf(event.message.usage);
    }
    if (event.type === 'message_delta' && usage && event.usage?.output_tokens !== undefined) {
      usage = { ...usage, output: event.usage.output_tokens };
    }
  };

  const feed = (text: string) => {
    pending += text;
    const blocks = pending.split(EVENT_BREAK);
    pending = blocks.pop() ?? '';
    blocks.flatMap(eventsIn).forEach(read);
  };

  const meter = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      feed(decoder.decode(chunk, { stream: true }));
      controller.enqueue(chunk);
    },
    async flush() {
      feed(`${decoder.decode()}${EVENT_BREAK}`);
      if (usage && model) {
        await onUsage({ model, usage });
      }
    }
  });

  return new Response(reply.body?.pipeThrough(meter) ?? null, { status: reply.status, headers: passedOn(reply) });
}

export async function metered(reply: Response, onUsage: OnUsage): Promise<Response> {
  if (!reply.ok) {
    return reply;
  }
  if (reply.headers.get('content-type')?.includes(STREAM_TYPE)) {
    return meterStream(reply, onUsage);
  }

  return meterJson(reply, onUsage);
}
