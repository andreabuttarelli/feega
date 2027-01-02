import { describe, expect, it, vi } from 'vitest';
import { OneChatMode } from '../transport/trail-leg';
import { trailsOf, type TextStore } from '../transport/trails';
import { AppFocus, DeviceReady, hostChatId, VIEWING_REPEAT_MS, ViewingReporter } from './viewing-reporter';

const memoryStore = (): TextStore => {
  let held: string | null = null;

  return { load: async () => held, save: async (text) => void (held = text) };
};

const setup = () => {
  const sent: Array<string | null> = [];
  const reporter = new ViewingReporter({
    report: (chat) => sent.push(chat),
    every: (ms, run) => {
      const timer = setInterval(run, ms);

      return () => clearInterval(timer);
    }
  });

  return { sent, reporter };
};

describe('ViewingReporter', () => {
  it('sends the open chat, repeats every 30 s, and sends null on close', () => {
    vi.useFakeTimers();
    const { sent, reporter } = setup();
    reporter.setReady(DeviceReady.Registered);

    reporter.open('chat-1');
    expect(sent).toEqual(['chat-1']);

    vi.advanceTimersByTime(VIEWING_REPEAT_MS);
    expect(sent).toEqual(['chat-1', 'chat-1']);

    vi.advanceTimersByTime(VIEWING_REPEAT_MS);
    expect(sent).toEqual(['chat-1', 'chat-1', 'chat-1']);

    reporter.open(null);
    expect(sent).toEqual(['chat-1', 'chat-1', 'chat-1', null]);

    vi.advanceTimersByTime(VIEWING_REPEAT_MS * 2);
    expect(sent).toEqual(['chat-1', 'chat-1', 'chat-1', null]);
    vi.useRealTimers();
  });

  it('sends null on background, stops repeating, and resumes when active again', () => {
    vi.useFakeTimers();
    const { sent, reporter } = setup();
    reporter.setReady(DeviceReady.Registered);
    reporter.open('chat-1');

    reporter.setFocus(AppFocus.Background);
    expect(sent).toEqual(['chat-1', null]);

    vi.advanceTimersByTime(VIEWING_REPEAT_MS * 2);
    expect(sent).toEqual(['chat-1', null]);

    reporter.open(null);
    expect(sent).toEqual(['chat-1', null]);

    reporter.open('chat-2');
    expect(sent).toEqual(['chat-1', null]);

    reporter.setFocus(AppFocus.Active);
    expect(sent).toEqual(['chat-1', null, 'chat-2']);

    vi.advanceTimersByTime(VIEWING_REPEAT_MS);
    expect(sent).toEqual(['chat-1', null, 'chat-2', 'chat-2']);
    vi.useRealTimers();
  });

  it('reports an already open thread once device registration finishes', () => {
    vi.useFakeTimers();
    const { sent, reporter } = setup();

    reporter.open('chat-1');
    expect(sent).toEqual([]);

    reporter.setReady(DeviceReady.Registered);
    expect(sent).toEqual(['chat-1']);

    reporter.setReady(DeviceReady.Unregistered);
    vi.advanceTimersByTime(VIEWING_REPEAT_MS * 2);
    expect(sent).toEqual(['chat-1']);
    vi.useRealTimers();
  });

  it('ignores closing an older chat after a newer chat already opened', () => {
    vi.useFakeTimers();
    const { sent, reporter } = setup();
    reporter.setReady(DeviceReady.Registered);

    reporter.open('chat-1');
    reporter.open('chat-2');
    reporter.close('chat-1');
    expect(sent).toEqual(['chat-1', 'chat-2']);

    reporter.close('chat-2');
    expect(sent).toEqual(['chat-1', 'chat-2', null]);
    vi.useRealTimers();
  });
});

describe('hostChatId', () => {
  it('resolves the real host chat id from trail legs, prefixed ids, and away ids', async () => {
    const trails = trailsOf(memoryStore());
    await trails.begin('trail-1', { chat: 'mac|c1', project: 'site' });
    await trails.move('trail-1', { chat: 'mac|c2', project: 'shop' });

    expect(hostChatId(trails, 'trail-1', OneChatMode.On)).toBe('c2');
    expect(hostChatId(trails, 'mac|c1', OneChatMode.On)).toBe('c1');
    expect(hostChatId(trails, 'mac|away:proj:c9', OneChatMode.On)).toBe('c9');
    expect(hostChatId(trails, 'plain-chat', OneChatMode.On)).toBe('plain-chat');
  });

  it('returns null for unresolved trails, new chats, kept stubs, and null', () => {
    const trails = trailsOf(memoryStore());

    expect(hostChatId(trails, null, OneChatMode.On)).toBeNull();
    expect(hostChatId(trails, 'new', OneChatMode.On)).toBeNull();
    expect(hostChatId(trails, 'trail-missing', OneChatMode.On)).toBeNull();
    expect(hostChatId(trails, 'cloud-p1|kept-1234', OneChatMode.On)).toBeNull();
  });
});
