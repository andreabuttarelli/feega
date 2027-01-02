import { DIRECT_MAX_TOKENS, DIRECT_MODEL, DIRECT_SYSTEM, WORK_TOOL, type DirectBlock, type DirectTurn } from '../../../../packages/direct-answer/src';
import type { ToolDef, ToolResult } from './board-tools';

export const MAX_ROUNDS = 12;
export const PING_MS = 5000;

type ModelMessage = {
  role: 'user' | 'assistant';
  content: string | DirectBlock[] | AssistantBlock[] | ToolResultBlock[];
};

export type LoopPorts = {
  send: (body: string, signal: AbortSignal) => Promise<Response>;
  emit: (chunk: string) => void | Promise<void>;
  ping: () => void | Promise<void>;
  tools: {
    definitions: ToolDef[];
    run: (name: string, input: Record<string, unknown>) => Promise<ToolResult>;
  };
  signal: AbortSignal;
  system?: string;
  pingMs?: number;
  maxRounds?: number;
};

type Delta = { type?: string; text?: string; partial_json?: string };

type ContentBlock = { type?: string; id?: string; name?: string; input?: unknown; text?: string };

type ModelEvent = { type?: string; index?: number; content_block?: ContentBlock; delta?: Delta };

type BlockState = { type: string; id?: string; name?: string; inputJson: string; text: string; initialInput?: unknown };

type ToolUse = { id: string; name: string; input: Record<string, unknown> };

type AssistantBlock = { type: 'text'; text: string } | { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> };

type ToolResultBlock = { type: 'tool_result'; tool_use_id: string; content: string; is_error?: boolean };

const WORK_DEF = {
  name: WORK_TOOL,
  description: "Start work on the app's code or run the app.",
  input_schema: { type: 'object', properties: {} }
};

const eventText = (type: string, data: unknown): string => `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;

const stopEvent = (): string => eventText('message_stop', { type: 'message_stop' });

export const pingEvent = (): string => eventText('ping', { type: 'ping' });

function parseInput(inputJson: string, initialInput: unknown): Record<string, unknown> {
  if (inputJson.trim() !== '') {
    try {
      const parsed = JSON.parse(inputJson);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return {};
    }
  }
  if (initialInput && typeof initialInput === 'object' && !Array.isArray(initialInput)) {
    return initialInput as Record<string, unknown>;
  }

  return {};
}

async function* readEvents(body: ReadableStream<Uint8Array>, signal: AbortSignal): AsyncGenerator<ModelEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let lines: string[] = [];

  const flush = (): ModelEvent | null => {
    let data = '';
    for (const line of lines) {
      if (!line.startsWith('data:')) {
        continue;
      }
      const sliceFrom = line.startsWith('data: ') ? 6 : 5;
      data += (data ? '\n' : '') + line.slice(sliceFrom);
    }
    lines = [];
    if (!data) {
      return null;
    }
    try {
      return JSON.parse(data) as ModelEvent;
    } catch {
      return null;
    }
  };

  const parse = (chunk: string, end = false): ModelEvent[] => {
    buffer += chunk;
    const out: ModelEvent[] = [];
    while (true) {
      const at = buffer.indexOf('\n');
      if (at === -1) {
        break;
      }
      let line = buffer.slice(0, at);
      buffer = buffer.slice(at + 1);
      if (line.endsWith('\r')) {
        line = line.slice(0, -1);
      }
      if (line !== '') {
        lines.push(line);
        continue;
      }
      const event = flush();
      if (event) {
        out.push(event);
      }
    }
    if (end) {
      if (buffer.length > 0) {
        const line = buffer.endsWith('\r') ? buffer.slice(0, -1) : buffer;
        if (line !== '') {
          lines.push(line);
        }
        buffer = '';
      }
      const event = flush();
      if (event) {
        out.push(event);
      }
    }

    return out;
  };

  const cancel = () => reader.cancel().catch(() => undefined);
  signal.addEventListener('abort', cancel, { once: true });
  let ended = false;

  try {
    while (true) {
      if (signal.aborted) {
        cancel();

        return;
      }
      const { value, done } = await reader.read();
      if (done) {
        ended = true;
        break;
      }
      for (const event of parse(decoder.decode(value, { stream: true }))) {
        yield event;
      }
    }
    for (const event of parse(decoder.decode(), true)) {
      yield event;
    }
  } finally {
    signal.removeEventListener('abort', cancel);
    if (!ended) {
      await cancel();
    }
  }
}

type Round =
  | { kind: 'reply'; blocks: AssistantBlock[]; toolUses: ToolUse[] }
  | { kind: 'end' };

async function readRound(reply: Response, ports: LoopPorts): Promise<Round> {
  const blocks = new Map<number, BlockState>();
  let text = '';
  let sawError = false;
  let sawStop = false;

  for await (const event of readEvents(reply.body as ReadableStream<Uint8Array>, ports.signal)) {
    if (ports.signal.aborted) {
      return { kind: 'end' };
    }
    if (event.type === 'message_stop') {
      sawStop = true;
      continue;
    }
    if (event.type === 'content_block_start') {
      const index = event.index ?? 0;
      const raw = event.content_block ?? {};
      blocks.set(index, {
        type: raw.type ?? '',
        id: raw.id,
        name: raw.name,
        inputJson: '',
        text: typeof raw.text === 'string' ? raw.text : '',
        initialInput: raw.input
      });
      continue;
    }
    if (event.type === 'content_block_delta') {
      const index = event.index ?? 0;
      const block = blocks.get(index) ?? { type: event.delta?.type === 'text_delta' ? 'text' : '', inputJson: '', text: '' };
      blocks.set(index, block);
      if (event.delta?.type === 'text_delta' && typeof event.delta.text === 'string') {
        block.text += event.delta.text;
        text += event.delta.text;
        await ports.emit(eventText('content_block_delta', { type: 'content_block_delta', index, delta: { type: 'text_delta', text: event.delta.text } }));
        continue;
      }
      if (event.delta?.type === 'input_json_delta' && typeof event.delta.partial_json === 'string') {
        block.inputJson += event.delta.partial_json;
      }
      continue;
    }
    if (event.type === 'error') {
      sawError = true;
      await ports.emit(eventText('error', event));
      break;
    }
  }

  if (ports.signal.aborted || sawError) {
    return { kind: 'end' };
  }
  if (!sawStop) {
    await ports.emit(eventText('error', { type: 'error', error: { type: 'api_error', message: 'The answer could not be made.' } }));

    return { kind: 'end' };
  }
  const assistant: AssistantBlock[] = [];
  const toolUses: ToolUse[] = [];
  const ordered = [...blocks.entries()].sort(([a], [b]) => a - b);
  for (const [, block] of ordered) {
    if (block.type === 'text') {
      if (block.text.length > 0) {
        assistant.push({ type: 'text', text: block.text });
      }
      continue;
    }
    if (block.type === 'tool_use') {
      const use: ToolUse = { id: block.id ?? '', name: block.name ?? '', input: parseInput(block.inputJson, block.initialInput) };
      assistant.push({ type: 'tool_use', id: use.id, name: use.name, input: use.input });
      toolUses.push(use);
    }
  }
  if (assistant.length === 0 && text.length > 0) {
    assistant.push({ type: 'text', text });
  }

  return { kind: 'reply', blocks: assistant, toolUses };
}

function resultBlock(id: string, result: ToolResult): ToolResultBlock {
  return { type: 'tool_result', tool_use_id: id, content: result.content, ...(result.isError && { is_error: true }) };
}

async function withPing<T>(ports: LoopPorts, work: () => Promise<T>): Promise<T> {
  const timer = setInterval(() => {
    void Promise.resolve(ports.ping()).catch(() => undefined);
  }, ports.pingMs ?? PING_MS);
  try {
    return await work();
  } finally {
    clearInterval(timer);
  }
}

const bodyOf = (messages: ModelMessage[], system: string, tools: ToolDef[]): string =>
  JSON.stringify({
    model: DIRECT_MODEL,
    max_tokens: DIRECT_MAX_TOKENS,
    stream: true,
    system,
    tools: [...tools, WORK_DEF],
    messages
  });

export async function runLoop(turns: DirectTurn[], ports: LoopPorts): Promise<void> {
  const messages: ModelMessage[] = turns.map((turn) => ({ role: turn.role, content: turn.content }));
  const system = ports.system ?? DIRECT_SYSTEM;
  const maxRounds = ports.maxRounds ?? MAX_ROUNDS;
  let changed = false;

  for (let round = 0; round < maxRounds; round += 1) {
    if (ports.signal.aborted) {
      return;
    }
    const reply = await ports.send(bodyOf(messages, system, ports.tools.definitions), ports.signal);
    if (ports.signal.aborted) {
      await reply.body?.cancel().catch(() => undefined);
      return;
    }
    if (!reply.ok || !reply.body) {
      await ports.emit(eventText('error', { type: 'error', error: { type: 'api_error', message: 'The answer could not be made.' } }));
      return;
    }
    const answer = await readRound(reply, ports);
    if (answer.kind !== 'reply') {
      return;
    }
    if (answer.toolUses.length === 0) {
      await ports.emit(stopEvent());
      return;
    }
    const outcomes = new Array<ToolResultBlock | null>(answer.toolUses.length).fill(null);
    for (let at = 0; at < answer.toolUses.length; at += 1) {
      const use = answer.toolUses[at];
      if (use.name === WORK_TOOL) {
        continue;
      }
      if (ports.signal.aborted) {
        return;
      }
      const result = await withPing(ports, () => ports.tools.run(use.name, use.input));
      if (result.changed) {
        changed = true;
      }
      outcomes[at] = resultBlock(use.id, result);
    }
    const workAt = answer.toolUses.flatMap((use, at) => (use.name === WORK_TOOL ? [at] : []));
    if (workAt.length > 0) {
      if (!changed) {
        if (ports.signal.aborted) {
          return;
        }
        const first = answer.toolUses[workAt[0]];
        await ports.emit(eventText('content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: first?.id || WORK_TOOL, name: WORK_TOOL, input: {} } }));
        await ports.emit(stopEvent());
        return;
      }
      for (const at of workAt) {
        outcomes[at] = { type: 'tool_result', tool_use_id: answer.toolUses[at].id, content: 'The boards were changed in this request. Answer with words only; do not call start_work.', is_error: true };
      }
    }
    if (answer.blocks.length > 0) {
      messages.push({ role: 'assistant', content: answer.blocks });
    }
    messages.push({ role: 'user', content: outcomes.filter((one): one is ToolResultBlock => one !== null) });
  }

  if (!ports.signal.aborted) {
    await ports.emit(eventText('error', { type: 'error', error: { type: 'api_error', message: 'The answer took too many steps.' } }));
  }
}
