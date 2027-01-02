import { describe, expect, it, vi } from 'vitest';
import { GroupCall, type GroupCard, type GroupLink, type GroupNote } from '../ai/group-messages';
import { MAX_TEXT } from '../phone/phone-standing';
import { groupCalls, vettedCall } from './group-calls';

const CARD: GroupCard = { chat: 'c1', project: '0123456789abcdef', projectName: 'shop', name: 'Shop', face: { shape: 'round', color: 'red', face: 'happy' }, provider: 'opencode' };

const NOTE: GroupNote = { from: CARD, to: 'c2', text: 'hello', run: 'r1', origin: 'c1', chats: ['c1'], messages: 1 };

const call = (over: Record<string, unknown> = {}) => ({ kind: 'group-call', cid: 'cid1', call: GroupCall.Chat, body: { chat: 'c2' }, ...over });

const fakeLink = (over: Partial<GroupLink> = {}): GroupLink => ({
  mates: () => [],
  find: vi.fn(async () => ({ ...CARD, open: true })),
  deliver: vi.fn(async () => ({ ok: true as const, handle: 'h1' })),
  answer: vi.fn(async () => ({ reply: 'Hello' })),
  spend: vi.fn(async () => ({ messages: 1, stopped: false })),
  stop: vi.fn(async () => undefined),
  ...over
});

describe('validating a group call', () => {
  it.each([
    ['chat', { chat: 'c2' }],
    ['deliver', NOTE],
    ['reply', { chat: 'c2', handle: 'h1' }],
    ['spend', { chat: 'c2', run: 'r1' }],
    ['stop', { chat: 'c2', run: 'r1' }]
  ])('accepts a strict %s call', (name, body) => {
    expect(vettedCall({ kind: 'group-call', cid: 'cid1', call: name, body })).toMatchObject({ cid: 'cid1', call: name });
  });

  it.each([
    ['another kind', call({ kind: 'ai-send' })],
    ['no cid', call({ cid: undefined })],
    ['a bad cid', call({ cid: '../x' })],
    ['a long cid', call({ cid: 'x'.repeat(201) })],
    ['an unknown call', call({ call: 'other' })],
    ['a chat call with no chat', call({ body: {} })],
    ['a chat call with a bad chat', call({ body: { chat: '../x' } })],
    ['a deliver call with no card', call({ call: GroupCall.Deliver, body: { ...NOTE, from: null } })],
    ['a deliver call with a bad face', call({ call: GroupCall.Deliver, body: { ...NOTE, from: { ...CARD, face: { shape: 'x', color: 'y' } } } })],
    ['a deliver call with a bad project', call({ call: GroupCall.Deliver, body: { ...NOTE, from: { ...CARD, project: '../x' } } })],
    ['a deliver call with a long text', call({ call: GroupCall.Deliver, body: { ...NOTE, text: 'x'.repeat(MAX_TEXT + 1) } })],
    ['a deliver call with too many chats', call({ call: GroupCall.Deliver, body: { ...NOTE, chats: Array.from({ length: 65 }, () => 'c1') } })],
    ['a deliver call with a bad chat in chats', call({ call: GroupCall.Deliver, body: { ...NOTE, chats: ['c1', '../x'] } })],
    ['a deliver call over budget', call({ call: GroupCall.Deliver, body: { ...NOTE, messages: 9 } })],
    ['a reply call with no handle', call({ call: GroupCall.Reply, body: { chat: 'c2' } })],
    ['a reply call with a bad handle', call({ call: GroupCall.Reply, body: { chat: 'c2', handle: '../x' } })],
    ['a spend call with no run', call({ call: GroupCall.Spend, body: { chat: 'c2' } })],
    ['a stop call with a bad run', call({ call: GroupCall.Stop, body: { chat: 'c2', run: 'x'.repeat(201) } })],
    ['a null message', null]
  ])('refuses %s', (_name, message) => {
    expect(vettedCall(message as never)).toBeNull();
  });
});

describe('answering a group call', () => {
  it('uses the local link and never answers a closed chat to find', async () => {
    const link = fakeLink({ find: vi.fn(async () => ({ ...CARD, open: false })) });
    expect(await groupCalls(link).answer(GroupCall.Chat, { chat: 'c2' }, 'cid1')).toBeNull();
  });

  it('delivers, spends and stops on the local link', async () => {
    const link = fakeLink();
    const calls = groupCalls(link);

    expect(await calls.answer(GroupCall.Deliver, NOTE, 'cid1')).toEqual({ ok: true, handle: 'h1' });
    expect(link.deliver).toHaveBeenCalledWith(NOTE);
    expect(await calls.answer(GroupCall.Spend, { chat: 'c2', run: 'r1' }, 'cid2')).toEqual({ messages: 1, stopped: false });
    expect(link.spend).toHaveBeenCalledWith('c2', 'r1');
    await calls.answer(GroupCall.Stop, { chat: 'c2', run: 'r1' }, 'cid3');
    expect(link.stop).toHaveBeenCalledWith('c2', 'r1');
  });

  it('asks the same reply handle once', async () => {
    const link = fakeLink();
    let done = () => {};
    const waiting = new Promise<{ reply: string }>((resolve) => (done = () => resolve({ reply: 'Hello' })));
    link.answer = vi.fn(async () => waiting);
    const calls = groupCalls(link);
    const first = calls.answer(GroupCall.Reply, { chat: 'c2', handle: 'h1' }, 'cid1');
    const second = calls.answer(GroupCall.Reply, { chat: 'c2', handle: 'h1' }, 'cid2');
    done();

    expect(await Promise.all([first, second])).toEqual([{ reply: 'Hello' }, { reply: 'Hello' }]);
    expect(link.answer).toHaveBeenCalledTimes(1);
  });

  it('reuses the promise of one deliver, spend and stop cid', async () => {
    const link = fakeLink();
    let done = () => {};
    const waiting = new Promise<{ ok: true; handle: string }>((resolve) => (done = () => resolve({ ok: true, handle: 'h1' })));
    link.deliver = vi.fn(async () => waiting);
    const calls = groupCalls(link);
    const first = calls.answer(GroupCall.Deliver, NOTE, 'cid-d');
    const second = calls.answer(GroupCall.Deliver, NOTE, 'cid-d');
    done();

    expect(await Promise.all([first, second])).toEqual([{ ok: true, handle: 'h1' }, { ok: true, handle: 'h1' }]);
    expect(link.deliver).toHaveBeenCalledTimes(1);
    expect(await calls.answer(GroupCall.Spend, { chat: 'c2', run: 'r1' }, 'cid-s')).toEqual({ messages: 1, stopped: false });
    expect(await calls.answer(GroupCall.Spend, { chat: 'c2', run: 'r1' }, 'cid-s')).toEqual({ messages: 1, stopped: false });
    expect(link.spend).toHaveBeenCalledTimes(1);
    await calls.answer(GroupCall.Stop, { chat: 'c2', run: 'r1' }, 'cid-x');
    await calls.answer(GroupCall.Stop, { chat: 'c2', run: 'r1' }, 'cid-x');
    expect(link.stop).toHaveBeenCalledTimes(1);
  });

  it('keeps the newest three hundred call cids', async () => {
    const link = fakeLink();
    const calls = groupCalls(link);
    for (let i = 0; i <= 300; i += 1) {
      await calls.answer(GroupCall.Spend, { chat: 'c2', run: 'r1' }, `cid-${i}`);
    }
    await calls.answer(GroupCall.Spend, { chat: 'c2', run: 'r1' }, 'cid-300');
    expect(link.spend).toHaveBeenCalledTimes(301);
    await calls.answer(GroupCall.Spend, { chat: 'c2', run: 'r1' }, 'cid-0');
    expect(link.spend).toHaveBeenCalledTimes(302);
  });
});
