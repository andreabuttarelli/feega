import type { TokenUsage } from './model-prices';

export enum Wire {
  Anthropic = 'anthropic',
  OpenAI = 'openai'
}

export type Metered = { model: string; usage: TokenUsage; costUsd?: number };

type Billed = { usage?: { gateway_cost?: number } | null; provider_metadata?: { gateway?: { gatewayCost?: string } } };

export type MeterHooks = {
  done: (seen: Metered) => unknown;
  cut: (seen: Metered | null) => unknown;
  progress?: (seen: Metered) => unknown;
};

type RawUsage = {
  input_tokens?: number;
  output_tokens?: number;
  cache_read_input_tokens?: number;
  cache_creation_input_tokens?: number;
  cache_creation?: { ephemeral_5m_input_tokens?: number; ephemeral_1h_input_tokens?: number };
};

type OpenAIUsage = { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number; cache_write_tokens?: number; cache_creation_input_tokens?: number } };

type OpenAIChunk = { model?: string; usage?: OpenAIUsage | null; choices?: { delta?: { content?: string | null; tool_calls?: { function?: { arguments?: string } }[] } }[] };

const DONE_MARK = '[DONE]';

const costOf = (reply: Billed): { costUsd?: number } => {
  const costUsd = Number(reply.provider_metadata?.gateway?.gatewayCost ?? reply.usage?.gateway_cost);

  return costUsd > 0 ? { costUsd } : {};
};

const openaiUsageOf = (raw: OpenAIUsage = {}): TokenUsage => {
  const cached = raw.prompt_tokens_details?.cached_tokens ?? 0;

  const uncached = Math.max(0, (raw.prompt_tokens ?? 0) - cached);
  const written = Math.min(uncached, raw.prompt_tokens_details?.cache_write_tokens ?? raw.prompt_tokens_details?.cache_creation_input_tokens ?? uncached);

  return { input: uncached - written, output: raw.completion_tokens ?? 0, cacheRead: cached, cacheWrite5m: written, cacheWrite1h: 0 };
};

const openaiCharsOf = (chunk: OpenAIChunk): number =>
  (chunk.choices ?? []).reduce((sum, choice) => sum + (choice.delta?.content?.length ?? 0) + (choice.delta?.tool_calls ?? []).reduce((inner, call) => inner + (call.function?.arguments?.length ?? 0), 0), 0);

type StreamEvent = { type?: string; message?: { model?: string; usage?: RawUsage }; usage?: RawUsage; delta?: { text?: string; thinking?: string; partial_json?: string } };

const STREAM_TYPE = 'text/event-stream';
const DATA_PREFIX = 'data:';
const EVENT_BREAK = '\n\n';
const DROPPED_HEADERS = ['content-length', 'content-encoding', 'transfer-encoding'];
const CHARS_PER_TOKEN_FLOOR = 3;

const usageOf = (raw: RawUsage = {}): TokenUsage => {
  const split = raw.cache_creation;
  const written = raw.cache_creation_input_tokens ?? 0;
  const hourly = split?.ephemeral_1h_input_tokens ?? 0;

  return {
    input: raw.input_tokens ?? 0,
    output: raw.output_tokens ?? 0,
    cacheRead: raw.cache_read_input_tokens ?? 0,
    cacheWrite5m: split ? (split.ephemeral_5m_input_tokens ?? 0) : written,
    cacheWrite1h: hourly
  };
};

const reported = (raw: RawUsage): RawUsage => Object.fromEntries(Object.entries(raw).filter(([, value]) => value !== null));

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

const bodyOf = (text: string): Billed & { model?: string; usage?: RawUsage } => {
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
};

async function meterJson(reply: Response, hooks: MeterHooks, wire: Wire): Promise<Response> {
  const text = await reply.text();
  const body = bodyOf(text);
  if (body.model && body.usage) {
    await hooks.done({ model: body.model, usage: wire === Wire.OpenAI ? openaiUsageOf(body.usage as OpenAIUsage) : usageOf(body.usage), ...costOf(body as Billed) });
  }

  return new Response(text, { status: reply.status, headers: passedOn(reply) });
}

const textOf = (event: StreamEvent): string => event.delta?.text ?? event.delta?.thinking ?? event.delta?.partial_json ?? '';

function meterStream(reply: Response, hooks: MeterHooks, wire: Wire): Response {
  const decoder = new TextDecoder();
  const upstream = reply.body!.getReader();
  let pending = '';
  let model = '';
  let usage: TokenUsage | null = null;
  let raw: RawUsage = {};
  let cost: { costUsd?: number } = {};
  let streamedChars = 0;
  let finished = false;
  let settled = false;

  const readOpenAI = (chunk: OpenAIChunk) => {
    if (chunk.model && !model) {
      model = chunk.model;
      usage = openaiUsageOf();
    }
    streamedChars += openaiCharsOf(chunk);
    if (chunk.usage) {
      usage = openaiUsageOf(chunk.usage);
      cost = costOf(chunk as Billed);
      finished = true;
    }
  };

  const read = (event: StreamEvent) => {
    if (wire === Wire.OpenAI) {
      return readOpenAI(event as unknown as OpenAIChunk);
    }
    if (event.type === 'message_start' && event.message) {
      model = event.message.model ?? '';
      raw = event.message.usage ?? {};
      usage = usageOf(raw);
    }
    if (event.type === 'content_block_delta') {
      streamedChars += textOf(event).length;
    }
    if (event.type === 'message_delta' && usage && event.usage?.output_tokens !== undefined) {
      raw = { ...raw, ...reported(event.usage) };
      usage = usageOf(raw);
      cost = costOf(event as Billed);
      finished = true;
    }
  };

  const feed = (text: string) => {
    pending += text;
    const blocks = pending.split(EVENT_BREAK);
    pending = blocks.pop() ?? '';
    blocks.flatMap(eventsIn).forEach(read);
  };

  const estimate = (): Metered | null => {
    if (!usage || !model) {
      return null;
    }
    const output = Math.max(usage.output, Math.ceil(streamedChars / CHARS_PER_TOKEN_FLOOR));

    return { model, usage: { ...usage, output } };
  };

  const reportProgress = () => {
    const seen = estimate();
    seen && void hooks.progress?.(seen);
  };

  const settle = async () => {
    if (settled) {
      return;
    }
    settled = true;
    feed(`${decoder.decode()}${EVENT_BREAK}`);
    if (finished && usage && model) {
      await hooks.done({ model, usage, ...cost });
      return;
    }
    await hooks.cut(estimate());
  };

  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { done, value } = await upstream.read();
        if (done) {
          await settle();
          controller.close();
          return;
        }
        feed(decoder.decode(value, { stream: true }));
        reportProgress();
        controller.enqueue(value);
      } catch {
        controller.error(new Error('upstream stream failed'));
        await settle();
      }
    },
    async cancel() {
      await upstream.cancel().catch(() => undefined);
      await settle();
    }
  });

  return new Response(body, { status: reply.status, headers: passedOn(reply) });
}

export async function metered(reply: Response, hooks: MeterHooks, wire: Wire = Wire.Anthropic): Promise<Response> {
  if (!reply.ok || !reply.body) {
    return reply;
  }
  if (reply.headers.get('content-type')?.includes(STREAM_TYPE)) {
    return meterStream(reply, hooks, wire);
  }

  return meterJson(reply, hooks, wire);
}
