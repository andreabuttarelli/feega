import { describe, expect, it, vi } from 'vitest';
import { PushKind, type PushEvent } from '../../../../packages/share-protocol/src/push';
import { newlyReady, phonePush, viewingBoard, phonePushEnabled, PhoneOutcome, PUSH_BACKOFF_MS, PUSH_WINDOW_MS, VIEWING_TTL_MS, type PhonePushDeps } from './phone-push';

const answer = (chat = 'c1'): PushEvent => ({ kind: PushKind.Answer, agent: 'Claude', chat, title: 'Fix the header' });
const proposal = (id = 'p1'): PushEvent => ({ kind: PushKind.Proposal, agent: 'Claude', proposal: id });

function fixture(over: Partial<PhonePushDeps> = {}) {
  const deliver = vi.fn().mockResolvedValue(PhoneOutcome.Sent);
  let now = 0;
  const waiting: { at: number; run: () => void }[] = [];
  const deps: PhonePushDeps = { deliver, enabled: () => true, looking: () => false, after: (ms, run) => void waiting.push({ at: now + ms, run }), now: () => now, ...over };
  const settle = async (ms: number) => {
    now += ms;
    waiting.filter((each) => each.at <= now).forEach((each) => each.run());
    waiting.splice(0, waiting.length, ...waiting.filter((each) => each.at > now));
    await new Promise((resolve) => setImmediate(resolve));
  };

  return { push: phonePush(deps), deliver: deps.deliver as ReturnType<typeof vi.fn>, settle };
}

describe('phonePush', () => {
  it('sends nothing when the host is not signed in', async () => {
    const { push, settle } = fixture({ deliver: null });

    push(answer());
    await settle(PUSH_WINDOW_MS);
  });

  it('sends nothing when push is switched off', async () => {
    const { push, deliver, settle } = fixture({ enabled: () => false });

    push(answer());
    await settle(PUSH_WINDOW_MS);

    expect(deliver).not.toHaveBeenCalled();
  });

  it('sends nothing for a chat the user is looking at, but does for another', async () => {
    const { push, deliver, settle } = fixture({ looking: (chat) => chat === 'c1' });

    push(answer('c1'));
    push(answer('c2'));
    await settle(PUSH_WINDOW_MS);

    expect(deliver).toHaveBeenCalledWith([answer('c2')]);
  });

  it('puts the events of one window in a single request', async () => {
    const { push, deliver, settle } = fixture();

    push(answer('c1'));
    await settle(PUSH_WINDOW_MS - 1);
    push(proposal());
    await settle(1);

    expect(deliver).toHaveBeenCalledTimes(1);
    expect(deliver).toHaveBeenCalledWith([answer('c1'), proposal()]);
  });

  it('opens a new window after the first one is sent', async () => {
    const { push, deliver, settle } = fixture();

    push(answer('c1'));
    await settle(PUSH_WINDOW_MS);
    push(answer('c2'));
    await settle(PUSH_WINDOW_MS);

    expect(deliver).toHaveBeenCalledTimes(2);
  });

  it.each([PhoneOutcome.NoDevices, PhoneOutcome.Unavailable])('stops asking for a while after %s', async (outcome) => {
    const { push, deliver, settle } = fixture({ deliver: vi.fn().mockResolvedValue(outcome) });

    push(answer());
    await settle(PUSH_WINDOW_MS);
    push(answer('c2'));
    await settle(PUSH_WINDOW_MS);
    expect(deliver).toHaveBeenCalledTimes(1);

    await settle(PUSH_BACKOFF_MS);
    push(answer('c3'));
    await settle(PUSH_WINDOW_MS);
    expect(deliver).toHaveBeenCalledTimes(2);
  });

  it('never throws when the delivery fails', async () => {
    const { push, settle } = fixture({ deliver: vi.fn().mockRejectedValue(new Error('offline')) });

    push(answer());

    await expect(settle(PUSH_WINDOW_MS)).resolves.toBeUndefined();
  });
});

describe('phonePushEnabled', () => {
  const on = { notifyPhone: true };

  it('is on when the setting is on and nothing opts out', () => {
    expect(phonePushEnabled({}, on.notifyPhone)).toBe(true);
  });

  it.each([{ DO_NOT_TRACK: '1' }, { FEEGA_TELEMETRY: '0' }])('is off with %o', (env) => {
    expect(phonePushEnabled(env, true)).toBe(false);
  });

  it('is off when the setting is off', () => {
    expect(phonePushEnabled({}, false)).toBe(false);
  });
});

describe('newlyReady', () => {
  const item = (id: string) => ({ id, agent: 'Claude' });

  it('does not announce what was there when the session started', () => {
    const known = new Set<string>();

    expect(newlyReady(known, [item('a')], false)).toEqual([]);
    expect(newlyReady(known, [item('a'), item('b')], true)).toEqual([item('b')]);
    expect(newlyReady(known, [item('a'), item('b')], true)).toEqual([]);
  });
});

describe('viewingBoard', () => {
  const rig = () => {
    let now = 0;
    const board = viewingBoard(() => now);

    return { board, later: (ms: number) => void (now += ms) };
  };

  it('knows nothing until the window reports', () => {
    expect(rig().board.looking('c1')).toBe(false);
  });

  it('looks at every chat the window shows, docked, floating or expanded, while it has focus', () => {
    const { board } = rig();

    board.report(['c1', 'c2'], true);

    expect(board.looking('c1')).toBe(true);
    expect(board.looking('c2')).toBe(true);
    expect(board.looking('c3')).toBe(false);
  });

  it('does not look when the window lost focus', () => {
    const { board } = rig();

    board.report(['c1'], false);

    expect(board.looking('c1')).toBe(false);
  });

  it('forgets a window that stopped reporting', () => {
    const { board, later } = rig();
    board.report(['c1'], true);

    later(VIEWING_TTL_MS + 1);

    expect(board.looking('c1')).toBe(false);
  });
});
