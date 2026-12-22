import { describe, expect, it } from 'vitest';
import { compose, DEFAULT_SETTINGS, parseEvents, parseSettings, PushKind, type PushEvent } from './push';

const answer = (over: Partial<PushEvent> = {}): PushEvent => ({ kind: PushKind.Answer, agent: 'Claude', chat: 'c1', title: 'Fix the header', ...over });
const finished = (over: Partial<PushEvent> = {}): PushEvent => ({ kind: PushKind.Finished, agent: 'Claude', chat: 'c1', title: 'Fix the header', ...over });
const proposal = (over: Partial<PushEvent> = {}): PushEvent => ({ kind: PushKind.Proposal, agent: 'Claude', proposal: 'p1', ...over });

describe('parseEvents', () => {
  it('keeps only the allowed fields', () => {
    const events = parseEvents({ events: [{ ...answer(), prompt: 'rm -rf /', code: 'const a = 1', text: 'secret', file: '/etc/passwd' }] });

    expect(events).toEqual([answer()]);
  });

  it('refuses an empty batch, a huge batch and a wrong shape', () => {
    expect(parseEvents({ events: [] })).toBeNull();
    expect(parseEvents({ events: Array.from({ length: 21 }, () => answer()) })).toBeNull();
    expect(parseEvents({ events: [{ kind: 'other', agent: 'x' }] })).toBeNull();
    expect(parseEvents({ events: [{ kind: PushKind.Answer, agent: 'Claude' }] })).toBeNull();
    expect(parseEvents('nope')).toBeNull();
  });

  it('trims fields and strips control characters', () => {
    const [event] = parseEvents({ events: [answer({ agent: `  Cla\u0007ude ${'x'.repeat(100)}`, title: 'Line\none' })] })!;

    expect(event.agent.length).toBeLessThanOrEqual(60);
    expect(event.agent).not.toMatch(/\u0007/);
    expect(event.title).toBe('Line one');
  });

  it.each([
    ['an api key', 'use sk-abcdefghijklmnop1234 here'],
    ['a long token', 'a'.repeat(40)],
    ['a password assignment', 'password: hunter2'],
    ['code', 'const a = () => { return 1; }'],
    ['a feega key', 'feega_0123456789abcdef']
  ])('drops a title that looks like %s', (_, title) => {
    const [event] = parseEvents({ events: [answer({ title })] })!;

    expect(event.title).toBeUndefined();
  });
});

describe('parseSettings', () => {
  it('accepts a partial object of booleans', () => {
    expect(parseSettings({ finished: false })).toEqual({ finished: false });
  });

  it('refuses unknown keys and non booleans', () => {
    expect(parseSettings({ finished: 'no' })).toBeNull();
    expect(parseSettings({ sound: true })).toBeNull();
    expect(parseSettings(null)).toBeNull();
  });
});

describe('compose', () => {
  it('names the agent, the chat title and the kind of event', () => {
    expect(compose([answer()], DEFAULT_SETTINGS)).toMatchObject({ title: 'Claude', body: 'Needs your answer in "Fix the header"', channelId: 'answers', data: { v: 1, kind: 'answer', link: 'feega-mobile://thread/c1', chat: 'c1', count: 1 } });
    expect(compose([finished()], DEFAULT_SETTINGS)).toMatchObject({ body: 'Finished "Fix the header"', channelId: 'finished' });
    expect(compose([proposal()], DEFAULT_SETTINGS)).toMatchObject({ body: 'New proposal ready', channelId: 'proposals', data: { link: 'feega-mobile://swipes?focus=p1', proposal: 'p1' } });
  });

  it('leaves the title out when the setting hides it', () => {
    const message = compose([answer()], { ...DEFAULT_SETTINGS, hideTitle: true })!;

    expect(message.body).toBe('Needs your answer');
    expect(JSON.stringify(message)).not.toContain('Fix the header');
  });

  it('turns several close events into one notification', () => {
    const message = compose([answer(), answer({ chat: 'c2' }), finished({ chat: 'c3' })], DEFAULT_SETTINGS)!;

    expect(message).toMatchObject({ title: 'Claude', body: '2 need your answer, 1 finished', data: { kind: 'group', count: 3, link: 'feega-mobile://' } });
  });

  it('counts one chat once per kind', () => {
    const message = compose([answer(), answer()], DEFAULT_SETTINGS)!;

    expect(message.data).toMatchObject({ kind: 'answer', count: 1 });
  });

  it('uses Feega as the title when agents differ', () => {
    expect(compose([finished(), finished({ agent: 'Codex', chat: 'c2' })], DEFAULT_SETTINGS)).toMatchObject({ title: 'Feega', body: '2 finished' });
  });

  it('links to Swipes when the group holds only proposals, to the chat when it holds one', () => {
    expect(compose([proposal(), proposal({ proposal: 'p2' })], DEFAULT_SETTINGS)!.data.link).toBe('feega-mobile://swipes');
    expect(compose([answer(), finished()], DEFAULT_SETTINGS)!.data.link).toBe('feega-mobile://thread/c1');
  });

  it('drops the kinds a device switched off', () => {
    const settings = { ...DEFAULT_SETTINGS, finished: false };

    expect(compose([finished()], settings)).toBeNull();
    expect(compose([answer(), finished({ chat: 'c2' })], settings)).toMatchObject({ body: 'Needs your answer in "Fix the header"' });
  });

  it('encodes the chat id in the link', () => {
    expect(compose([answer({ chat: 'a b/c' })], DEFAULT_SETTINGS)!.data.link).toBe('feega-mobile://thread/a%20b%2Fc');
  });
});
