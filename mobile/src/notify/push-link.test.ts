import { describe, expect, it } from 'vitest';
import { OneChatMode } from '../transport/trail-leg';
import { trailsOf, type TextStore } from '../transport/trails';
import { findChatId, matchesFocus, parsePushLink, PushTarget, TapGate } from './push-link';

const memoryStore = (): TextStore => {
  let held: string | null = null;

  return { load: async () => held, save: async (text) => void (held = text) };
};

describe('parsePushLink', () => {
  it('accepts thread, inbox and legacy swipes deep link forms', () => {
    expect(parsePushLink('feega-mobile://thread/chat-42')).toEqual({ kind: PushTarget.Thread, id: 'chat-42' });
    expect(parsePushLink('feega-mobile://thread/chat%20with%20space')).toEqual({ kind: PushTarget.Thread, id: 'chat with space' });
    expect(parsePushLink('feega-mobile://swipes')).toEqual({ kind: PushTarget.Inbox, focus: null });
    expect(parsePushLink('feega-mobile://swipes?focus=prop-9')).toEqual({ kind: PushTarget.Inbox, focus: 'prop-9' });
    expect(parsePushLink('feega-mobile://swipes?focus=p%2F1')).toEqual({ kind: PushTarget.Inbox, focus: 'p/1' });
    expect(parsePushLink('feega-mobile://inbox')).toEqual({ kind: PushTarget.Inbox, focus: null });
    expect(parsePushLink('feega-mobile://inbox?focus=prop-9')).toEqual({ kind: PushTarget.Inbox, focus: 'prop-9' });
    expect(parsePushLink('feega-mobile://inbox/prop-9')).toEqual({ kind: PushTarget.Inbox, focus: 'prop-9' });
    expect(parsePushLink('feega-mobile://inbox/p%201')).toEqual({ kind: PushTarget.Inbox, focus: 'p 1' });
    expect(parsePushLink('feega-mobile://')).toEqual({ kind: PushTarget.Chats });
  });

  it('routes every unexpected or unsafe link to the Chats tab', () => {
    const rejected: unknown[] = [
      undefined,
      null,
      42,
      '',
      'https://oh.feega.app/settings',
      'feega-mobile://settings',
      'feega-mobile://delete-account',
      'feega-mobile://editor?host=h1',
      'feega-mobile://thread/',
      'feega-mobile://thread/a/b',
      'feega-mobile://thread/..',
      'feega-mobile://thread/%2e%2e',
      'feega-mobile://thread/a%2Fb',
      'feega-mobile://thread/chat-1?extra=1',
      'feega-mobile://thread/chat-1#hash',
      'feega-mobile://thread/%E0%A4%A',
      'feega-mobile://swipes/',
      'feega-mobile://swipes?focus=',
      'feega-mobile://swipes?other=1',
      'feega-mobile://swipes?focus=p1&other=2',
      'feega-mobile://swipes#frag',
      'feega-mobile://inbox/',
      'feega-mobile://inbox/a/b',
      'feega-mobile://inbox/..',
      'feega-mobile://inbox?focus=',
      'feega-mobile://inbox?other=1',
      'feega-mobile://inbox#frag'
    ];

    for (const link of rejected) {
      expect(parsePushLink(link)).toEqual({ kind: PushTarget.Chats });
    }
  });
});

describe('TapGate', () => {
  it('handles each notification once and ignores the local decisions notice', () => {
    const gate = new TapGate();

    expect(gate.take(null)).toBeNull();
    expect(gate.take({ id: 'feega.decisions', link: 'feega-mobile://swipes' })).toBeNull();

    expect(gate.take({ id: 'push-1', link: 'feega-mobile://thread/c1' })).toEqual({ kind: PushTarget.Thread, id: 'c1' });
    expect(gate.take({ id: 'push-1', link: 'feega-mobile://thread/c1' })).toBeNull();
    expect(gate.take({ id: 'push-2', link: 'feega-mobile://swipes?focus=p1' })).toEqual({ kind: PushTarget.Inbox, focus: 'p1' });
    expect(gate.take({ id: 'push-3', link: 'feega-mobile://inbox/p2' })).toEqual({ kind: PushTarget.Inbox, focus: 'p2' });
  });
});

describe('findChatId and matchesFocus', () => {
  it('resolves a bare host chat id to its trail or source-prefixed thread id', async () => {
    const trails = trailsOf(memoryStore());
    await trails.begin('trail-1', { chat: 'mac|c1', project: 'site' });

    expect(findChatId(trails, [], 'c1', OneChatMode.On)).toBe('trail-1');
    expect(findChatId(trails, [{ id: 'mac|c2' }], 'c2', OneChatMode.On)).toBe('mac|c2');
    expect(findChatId(trails, [{ id: 'mac|c2' }], 'mac|c2', OneChatMode.On)).toBe('mac|c2');
    expect(findChatId(trails, [], 'new', OneChatMode.On)).toBe('new');
    expect(findChatId(trails, [{ id: 'mac|c2' }], 'missing', OneChatMode.On)).toBe('missing');
  });

  it('matches focus against both full member ids and bare proposal ids', () => {
    expect(matchesFocus(['mac|p1'], 'p1')).toBe(true);
    expect(matchesFocus(['mac|p1'], 'mac|p1')).toBe(true);
    expect(matchesFocus(['mac|p1'], 'p2')).toBe(false);
    expect(matchesFocus(['mac|p1'], null)).toBe(false);
  });
});
