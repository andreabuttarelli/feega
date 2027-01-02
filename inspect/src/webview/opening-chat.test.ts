import { describe, expect, it } from 'vitest';
import type { StreamFetch, StreamReply } from '../../../packages/direct-answer/src';
import { AcpId } from '../host/ai/acp-agents';
import { ItemKind } from '../host/ai/transcript';
import { ToHost, type HostMessage } from '../messages';
import { OpeningPhase, adoptItemsOf, createOpeningChat, isPlainOpening, openingTurns, type ConnectTarget } from './opening-chat.svelte';

const encoder = new TextEncoder();
const sse = (event: Record<string, unknown>): string => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
const TEXT = (text: string) => sse({ type: 'content_block_delta', delta: { type: 'text_delta', text } });
const END = sse({ type: 'message_stop' });
const WORK = sse({ type: 'content_block_start', content_block: { type: 'tool_use', name: 'start_work', id: 't1', input: {} } }) + END;

const streamOf = (payload: string): StreamReply => ({
  ok: true,
  status: 200,
  body: new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(payload));
      controller.close();
    }
  })
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

function slowReply() {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({ start: (one) => void (controller = one) });

  return { reply: { ok: true, status: 200, body } as StreamReply, write: (text: string) => controller.enqueue(encoder.encode(text)) };
}

function rig(replies: StreamReply[], handOverMs?: number) {
  const sent: HostMessage[] = [];
  const bodies: { turns: unknown[] }[] = [];
  const shown: string[] = [];
  let arrive: (chat: string) => void = () => undefined;
  let made = 0;
  const send: StreamFetch = async (_url, init) => {
    bodies.push(JSON.parse(init.body));

    return replies[bodies.length - 1];
  };
  const target: ConnectTarget = {
    agent: AcpId.Feega,
    claim: (onChat) => ((arrive = onChat), 'r1'),
    host: (message) => void sent.push(message),
    said: (question) => void shown.push(question)
  };
  const chat = createOpeningChat({ send, newId: () => `m${++made}`, handOverMs });

  return { chat, target, sent, bodies, shown, arrive: (id: string) => arrive(id) };
}

describe('opening chat', () => {
  it('takes plain text and pictures with no chosen chat', () => {
    const plain = { pictures: 0, files: 0, chip: false, attachments: 0, chat: null };

    expect(isPlainOpening(plain)).toBe(true);
    expect(isPlainOpening({ ...plain, pictures: 1 })).toBe(true);
    expect([{ files: 1 }, { chip: true }, { attachments: 1 }, { chat: 'c1' }].map((one) => isPlainOpening({ ...plain, ...one }))).toEqual(Array(4).fill(false));
  });

  it('sends picture ids in the turn and keeps the pictures for the open project', async () => {
    const { chat, bodies, sent, target } = rig([streamOf(TEXT('one') + END)]);
    const picture = { id: '50000000-0000-4000-8000-000000000001', mimeType: 'image/png', data: 'AAAA' };
    chat.ask('look', [picture]);
    await settle();
    chat.connect(target);

    expect(bodies[0].turns).toEqual(openingTurns([], 'look', [picture]));
    expect(JSON.stringify(bodies[0])).toContain('"id":"50000000-0000-4000-8000-000000000001"');
    expect(sent).toEqual([{ kind: ToHost.AiAdopt, agent: AcpId.Feega, request: 'r1', items: adoptItemsOf([{ mid: 'm1', question: 'look', answer: 'one', pictures: [picture] }]) }]);
  });

  it('answers one at a time with the earlier turns', async () => {
    const { chat, bodies } = rig([streamOf(TEXT('one') + END), streamOf(TEXT('two') + END)]);
    chat.ask('first');
    chat.ask('second');
    await settle();

    expect(bodies[1]).toEqual({ turns: openingTurns([{ mid: 'm1', question: 'first', answer: 'one' }], 'second') });
    expect(chat.view().items).toMatchObject([{ text: 'first' }, { text: 'one' }, { text: 'second' }, { kind: ItemKind.Agent, text: 'two' }]);
  });

  it('keeps everything in order behind a message that needs the project', async () => {
    const { chat, bodies } = rig([streamOf(WORK)]);
    chat.ask('change it');
    await settle();
    chat.ask('and then');

    expect(bodies).toHaveLength(1);
    expect(chat.view()).toMatchObject({ waiting: true, holding: true, items: [{ text: 'change it' }, { text: 'and then' }] });
  });

  it('moves the answers first and the waiting messages into that same chat', async () => {
    const { chat, target, sent, shown, arrive } = rig([streamOf(TEXT('one') + END), streamOf(WORK)]);
    chat.ask('first');
    await settle();
    chat.ask('change it');
    await settle();
    chat.connect(target);
    chat.ask('written while moving');
    chat.connect(target);

    expect(sent).toEqual([{ kind: ToHost.AiAdopt, agent: AcpId.Feega, request: 'r1', items: adoptItemsOf([{ mid: 'm1', question: 'first', answer: 'one' }]) }]);
    arrive('c1');
    arrive('c1');

    expect(sent.slice(1)).toMatchObject([{ kind: ToHost.AiSend, mid: 'm2', text: 'change it', chat: 'c1' }, { kind: ToHost.AiSend, mid: 'm3', text: 'written while moving', chat: 'c1' }]);
    expect(shown).toEqual(['change it']);
    expect(chat.view()).toMatchObject({ phase: OpeningPhase.Done, holding: false });
  });

  it('lets an answer finish before it moves', async () => {
    const { reply, write } = slowReply();
    const { chat, target, sent } = rig([reply]);
    chat.ask('first');
    write(TEXT('hel'));
    await settle();
    chat.connect(target);

    expect(sent).toEqual([]);
    write(TEXT('lo') + END);
    await settle();

    expect(sent).toMatchObject([{ kind: ToHost.AiAdopt, items: [{ text: 'first', mid: 'm1' }, { text: 'hello' }] }]);
  });

  it('starts the chat with the first waiting message when nothing was answered', async () => {
    const { chat, target, sent, arrive } = rig([streamOf(WORK)]);
    chat.ask('change it');
    await settle();
    chat.ask('and then');
    chat.connect(target);
    arrive('c1');

    expect(sent).toMatchObject([{ mid: 'm1', run: AcpId.Feega, request: 'r1' }, { mid: 'm2', chat: 'c1' }]);
  });

  it('still sends what waits when the project never takes the answers', async () => {
    const { chat, target, sent } = rig([streamOf(TEXT('one') + END), streamOf(WORK)], 1);
    chat.ask('first');
    await settle();
    chat.ask('change it');
    await settle();
    chat.connect(target);
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(sent).toMatchObject([{ kind: ToHost.AiAdopt }, { kind: ToHost.AiSend, mid: 'm2', run: AcpId.Feega }]);
    expect(chat.view().holding).toBe(false);
  });

  it('sends every waiting message when the project never takes the answers', async () => {
    const { chat, target, sent, arrive } = rig([streamOf(TEXT('one') + END), streamOf(WORK)], 20);
    chat.ask('first');
    await settle();
    chat.ask('change it');
    await settle();
    chat.ask('and then');
    chat.connect(target);
    await new Promise((resolve) => setTimeout(resolve, 25));
    arrive('c1');

    expect(sent.slice(1)).toMatchObject([{ mid: 'm2', run: AcpId.Feega }, { mid: 'm3', chat: 'c1' }]);
    expect(chat.view().holding).toBe(false);
  });
});
