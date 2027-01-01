import type { Api } from '../transport/relay';

const MESSAGES_PATH = '/api/v1/ai/v1/messages';
const DIRECT_MODEL = 'claude-sonnet-5-6';
const DIRECT_MAX_TOKENS = 4096;
const DIRECT_STALL_MS = 20_000;
const DIRECT_TOTAL_MS = 120_000;
const DIRECT_MAX_WAITING = 20;
const WORK_TOOL = 'start_work';
const DIRECT_SYSTEM =
  "You are the person's agent in Feega. Answer directly and briefly in their language. If the request needs files, code, a page, a project or the web, call start_work and write nothing. Never claim to have done work.";

export enum DirectOutcome {
  Answered = 'answered',
  NeedsWork = 'needs-work',
  Failed = 'failed'
}

export type DirectTurn = { role: 'user' | 'assistant'; content: string };

export type DirectResult = { outcome: DirectOutcome.Answered; text: string } | { outcome: DirectOutcome.NeedsWork } | { outcome: DirectOutcome.Failed };

export type StreamReply = { ok: boolean; status: number; body: ReadableStream<Uint8Array> | null };

export type StreamFetch = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<StreamReply>;

export type DirectRequest = { api: Pick<Api, 'base' | 'token'>; turns: DirectTurn[]; onText: (text: string) => void; stallMs?: number; totalMs?: number; send?: StreamFetch };

export const allAnswered = (waiting: { chat: string | null; reply?: string }[], chat: string | null = null): boolean =>
  waiting.length < DIRECT_MAX_WAITING && waiting.every((one) => one.chat === chat && one.reply !== undefined);

const within = async <T>(work: Promise<T>, ms: number): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('stalled')), ms);
  });

  return Promise.race([work, late]).finally(() => clearTimeout(timer));
};

type SseEvent = {
  type?: string;
  delta?: { type?: string; text?: string };
  content_block?: { type?: string; name?: string };
};

const defaultSend: StreamFetch = async (url, init) => {
  const { fetch } = await import('expo/fetch');

  return fetch(url, init);
};

const parseBlock = (lines: string[]): SseEvent | null => {
  let data = '';

  for (const raw of lines) {
    const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
    if (!line.startsWith('data:')) {
      continue;
    }

    const sliceFrom = line.startsWith('data: ') ? 6 : 5;
    data += (data ? '\n' : '') + line.slice(sliceFrom);
  }

  if (!data) {
    return null;
  }

  return JSON.parse(data) as SseEvent;
};

const bodyOf = (turns: DirectTurn[]): string =>
  JSON.stringify({
    model: DIRECT_MODEL,
    max_tokens: DIRECT_MAX_TOKENS,
    stream: true,
    system: DIRECT_SYSTEM,
    tools: [{ name: WORK_TOOL, input_schema: { type: 'object', properties: {} } }],
    messages: turns
  });

export async function askDirect({ api, turns, onText, stallMs = DIRECT_STALL_MS, totalMs = DIRECT_TOTAL_MS, send = defaultSend }: DirectRequest): Promise<DirectResult> {
  const stop = new AbortController();
  const end = Date.now() + totalMs;
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;

  try {
    const reply = await within(send(`${api.base}${MESSAGES_PATH}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${api.token}`, 'content-type': 'application/json' },
      body: bodyOf(turns),
      signal: stop.signal
    }), stallMs);
    if (!reply.ok || !reply.body) {
      return { outcome: DirectOutcome.Failed };
    }

    reader = reply.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let eventLines: string[] = [];
    let text = '';

    const handle = (lines: string[]): DirectResult | null => {
      const event = parseBlock(lines);
      if (!event) {
        return null;
      }

      if (event.type === 'content_block_start' && event.content_block?.type === 'tool_use') {
        return { outcome: DirectOutcome.NeedsWork };
      }

      if (event.type === 'error') {
        return { outcome: DirectOutcome.Failed };
      }

      if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta' && typeof event.delta.text === 'string') {
        text += event.delta.text;
        onText(text);

        return null;
      }

      if (event.type === 'message_stop') {
        return text.length > 0 ? { outcome: DirectOutcome.Answered, text } : { outcome: DirectOutcome.Failed };
      }

      return null;
    };

    const feed = (chunk: string): DirectResult | null => {
      buffer += chunk;

      while (true) {
        const at = buffer.indexOf('\n');
        if (at === -1) {
          return null;
        }

        const line = buffer.slice(0, at);
        buffer = buffer.slice(at + 1);
        const trimmed = line.endsWith('\r') ? line.slice(0, -1) : line;
        if (trimmed !== '') {
          eventLines.push(trimmed);
          continue;
        }

        if (eventLines.length === 0) {
          continue;
        }

        const finished = handle(eventLines);
        eventLines = [];
        if (finished) {
          return finished;
        }
      }
    };

    while (true) {
      const { value, done } = await within(reader.read(), Math.min(stallMs, Math.max(end - Date.now(), 0)));
      if (done) {
        break;
      }

      const finished = feed(decoder.decode(value, { stream: true }));
      if (finished) {
        return finished;
      }
    }

    const tail = feed(decoder.decode());
    if (tail) {
      return tail;
    }

    if (buffer.length > 0) {
      eventLines.push(buffer);
    }

    if (eventLines.length > 0) {
      const finished = handle(eventLines);
      if (finished) {
        return finished;
      }
    }

    return { outcome: DirectOutcome.Failed };
  } catch {
    return { outcome: DirectOutcome.Failed };
  } finally {
    stop.abort();
    void reader?.cancel().catch(() => undefined);
  }
}
