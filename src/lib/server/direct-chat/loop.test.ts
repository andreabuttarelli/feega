import { describe, expect, it } from 'vitest';
import { runLoop, type LoopPorts } from './loop';
import type { ToolResult } from './board-tools';

const encoder = new TextEncoder();

const sse = (event: Record<string, unknown>): string => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;

const TEXT = (text: string): string => sse({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } });

const END = sse({ type: 'message_stop' });

const TOOL = (name: string, input: Record<string, unknown>, id = 't1'): string =>
  [
    sse({ type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id, name, input: {} } }),
    sse({ type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(input) } }),
    sse({ type: 'content_block_stop', index: 0 }),
    sse({ type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 1 } }),
    END
  ].join('');

const replyOf = (text: string): Response =>
  new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode(text));
        controller.close();
      }
    }),
    { status: 200, headers: { 'content-type': 'text/event-stream' } }
  );

function rig(responses: string[], run?: (name: string, input: Record<string, unknown>) => Promise<ToolResult>) {
  const emitted: string[] = [];
  const pings: string[] = [];
  const bodies: Record<string, any>[] = [];
  const calls: { name: string; input: Record<string, unknown> }[] = [];
  let count = 0;
  const tools: LoopPorts['tools'] = {
    definitions: [{ name: 'board_create', description: 'Create a board', input_schema: { type: 'object', properties: {} } }],
    run: async (name, input) => {
      calls.push({ name, input });
      if (run) {
        return run(name, input);
      }

      return { content: '{}', isError: false, changed: false };
    }
  };
  const send = async (body: string) => {
    bodies.push(JSON.parse(body));
    const reply = responses[count] ?? responses[responses.length - 1];
    count += 1;

    return replyOf(reply);
  };
  const ports = (signal: AbortSignal, pingMs = 5000): LoopPorts => ({
    send,
    emit: (chunk) => void emitted.push(chunk),
    ping: () => void pings.push('ping'),
    tools,
    signal,
    pingMs,
    system: 'system'
  });

  return { emitted, pings, bodies, calls, ports };
}

const TURNS = [{ role: 'user' as const, content: 'hi' }];

describe('direct chat loop', () => {
  it('answers words only', async () => {
    const world = rig([TEXT('Hello') + END]);
    const signal = new AbortController().signal;

    await runLoop(TURNS, world.ports(signal));

    expect(world.bodies).toHaveLength(1);
    expect(world.calls).toEqual([]);
    const out = world.emitted.join('');
    expect(out).toContain('"text":"Hello"');
    expect(out).toContain('message_stop');
  });

  it('creates one board then answers with words', async () => {
    const world = rig([TOOL('board_create', { title: 'Ideas' }), TEXT('Done') + END], async () => ({ content: '{"id":"ideas"}', isError: false, changed: true }));
    const signal = new AbortController().signal;

    await runLoop(TURNS, world.ports(signal));

    expect(world.bodies).toHaveLength(2);
    expect(world.calls).toEqual([{ name: 'board_create', input: { title: 'Ideas' } }]);
    const sent = world.bodies[1].messages;
    expect(sent[1].role).toBe('assistant');
    expect(sent[1].content[0]).toMatchObject({ type: 'tool_use', name: 'board_create' });
    expect(sent[2].role).toBe('user');
    expect(sent[2].content[0].type).toBe('tool_result');
    const out = world.emitted.join('');
    expect(out).toContain('"text":"Done"');
    expect(out).toContain('message_stop');
    expect(out).not.toContain('start_work');
  });

  it('forwards start_work alone to the reader', async () => {
    const world = rig([TOOL('start_work', {}, 'w1')]);
    const signal = new AbortController().signal;

    await runLoop(TURNS, world.ports(signal));

    expect(world.bodies).toHaveLength(1);
    expect(world.calls).toEqual([]);
    const out = world.emitted.join('');
    expect(out).toContain('"name":"start_work"');
    expect(out).toContain('content_block_start');
    expect(out).toContain('message_stop');
  });

  it('does not forward start_work after a board change and asks for words', async () => {
    const world = rig(
      [TOOL('board_create', { title: 'Ideas' }), TOOL('start_work', {}, 'w1'), TEXT('All set') + END],
      async () => ({ content: '{"id":"ideas"}', isError: false, changed: true })
    );
    const signal = new AbortController().signal;

    await runLoop(TURNS, world.ports(signal));

    expect(world.bodies).toHaveLength(3);
    const last = world.bodies[2].messages.at(-1);
    expect(last.content[0].content).toContain('words');
    const out = world.emitted.join('');
    expect(out).not.toContain('"name":"start_work"');
    expect(out).toContain('"text":"All set"');
  });

  it('stops at twelve rounds', async () => {
    const responses = Array.from({ length: 12 }, () => TOOL('board_create', { title: 'Ideas' }));
    const world = rig(responses, async () => ({ content: '{}', isError: false, changed: true }));
    const signal = new AbortController().signal;

    await runLoop(TURNS, world.ports(signal));

    expect(world.bodies).toHaveLength(12);
    expect(world.calls).toHaveLength(12);
  });

  it('stops before the next paid round when the reader is gone', async () => {
    const stop = new AbortController();
    const world = rig([TOOL('board_create', { title: 'Ideas' }), TEXT('Done') + END], async () => {
      stop.abort();

      return { content: '{}', isError: false, changed: true };
    });

    await runLoop(TURNS, world.ports(stop.signal));

    expect(world.bodies).toHaveLength(1);
    expect(world.calls).toHaveLength(1);
  });

  it('sends a ping while a slow tool runs', async () => {
    const world = rig([TOOL('board_create', { title: 'Ideas' }), TEXT('Done') + END], async () => {
      await new Promise((done) => setTimeout(done, 40));

      return { content: '{}', isError: false, changed: true };
    });
    const signal = new AbortController().signal;

    await runLoop(TURNS, world.ports(signal, 5));

    expect(world.pings.length).toBeGreaterThan(0);
    expect(world.emitted.join('')).toContain('"text":"Done"');
  });

  it('releases the hold of the round after an error event', async () => {
    const world = rig([]);
    let hold = 'open';
    const reply = new Response(
      new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(encoder.encode(sse({ type: 'error', error: { type: 'api_error', message: 'boom' } })));
        },
        cancel() {
          hold = 'released';
        }
      }),
      { status: 200, headers: { 'content-type': 'text/event-stream' } }
    );
    const signal = new AbortController().signal;

    await runLoop(TURNS, { ...world.ports(signal), send: async () => reply });

    expect(hold).toBe('released');
    expect(world.emitted.join('')).toContain('event: error');
  });

  it('treats a stream that ends without message_stop as a failure', async () => {
    const world = rig([TEXT('Half')]);
    const signal = new AbortController().signal;

    await runLoop(TURNS, world.ports(signal));

    const out = world.emitted.join('');
    expect(out).toContain('"text":"Half"');
    expect(out).toContain('event: error');
    expect(out).not.toContain('message_stop');
  });

  it('keeps board changes saved when a later stream ends without message_stop', async () => {
    const world = rig([TOOL('board_create', { title: 'Ideas' }), TEXT('Half')], async () => ({ content: '{"id":"ideas"}', isError: false, changed: true }));
    const signal = new AbortController().signal;

    await runLoop(TURNS, world.ports(signal));

    expect(world.bodies).toHaveLength(2);
    expect(world.calls).toHaveLength(1);
    const out = world.emitted.join('');
    expect(out).toContain('event: error');
    expect(out).not.toContain('message_stop');
  });
});
