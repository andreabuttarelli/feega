import { describe, expect, it } from 'vitest';
import { ATTACH_VERSION, AttachClient, AttachKind, EventLog, Outcome, Refusal, Resume, VERSIONS_BEHIND, helloOf, negotiate, seqText, unseq } from './attach';

const LIMITS = { windowMs: 600_000, maxBytes: 5 * 1024 * 1024 };
const clock = (start = 0) => {
  let now = start;

  return { now: () => now, advance: (ms: number) => void (now += ms) };
};

describe('protocol versions', () => {
  it('speaks with a host as old as two versions behind, and refuses an older one with a reason to update the host', () => {
    expect(negotiate(ATTACH_VERSION + VERSIONS_BEHIND, ATTACH_VERSION)).toEqual({ ok: true, version: ATTACH_VERSION });
    expect(negotiate(ATTACH_VERSION + VERSIONS_BEHIND + 1, ATTACH_VERSION)).toEqual({ ok: false, refusal: Refusal.UpdateHost });
  });

  it('tells a client older than the host to update itself', () => {
    expect(negotiate(ATTACH_VERSION, ATTACH_VERSION + VERSIONS_BEHIND + 1)).toEqual({ ok: false, refusal: Refusal.UpdateClient });
  });

  it('serves a client one version behind at the lower version', () => {
    expect(negotiate(ATTACH_VERSION, ATTACH_VERSION + 1)).toEqual({ ok: true, version: ATTACH_VERSION });
  });

  it('reads a hello only when it carries a whole version', () => {
    expect(helloOf({ kind: AttachKind.Hello, version: 1 })).toEqual({ version: 1 });
    expect(helloOf({ kind: AttachKind.Hello, version: 1, session: 'abc', seq: 4 })).toEqual({ version: 1, session: 'abc', seq: 4 });
    expect(helloOf({ kind: AttachKind.Hello })).toBeNull();
    expect(helloOf({ kind: AttachKind.Hello, version: 1.5 })).toBeNull();
    expect(helloOf({ kind: AttachKind.Hello, version: 1, seq: -1 })).toBeNull();
  });
});

describe('the event log', () => {
  it('numbers events from one and gives back exactly what a client missed, in order', () => {
    const log = new EventLog(LIMITS, () => 0);
    ['a', 'b', 'c', 'd'].forEach((text) => log.append(text));

    expect(log.since(2)).toEqual({ covered: true, events: [{ seq: 3, text: 'c' }, { seq: 4, text: 'd' }] });
    expect(log.since(4)).toEqual({ covered: true, events: [] });
    expect(log.since(0)).toEqual({ covered: true, events: ['a', 'b', 'c', 'd'].map((text, at) => ({ seq: at + 1, text })) });
    expect(log.head()).toBe(4);
  });

  it('drops events older than the window and says it no longer covers a client that missed them', () => {
    const time = clock();
    const log = new EventLog({ windowMs: 1000, maxBytes: LIMITS.maxBytes }, time.now);
    log.append('old');
    time.advance(1500);
    log.append('new');

    expect(log.since(0)).toEqual({ covered: false });
    expect(log.since(1)).toEqual({ covered: true, events: [{ seq: 2, text: 'new' }] });
  });

  it('drops the oldest events past the byte limit', () => {
    const log = new EventLog({ windowMs: LIMITS.windowMs, maxBytes: 10 }, () => 0);
    ['aaaa', 'bbbb', 'cccc'].forEach((text) => log.append(text));

    expect(log.since(0)).toEqual({ covered: false });
    expect(log.since(1)).toEqual({ covered: true, events: [{ seq: 2, text: 'bbbb' }, { seq: 3, text: 'cccc' }] });
    expect(log.bytes()).toBeLessThanOrEqual(10);
  });

  it('keeps the smaller of the two limits', () => {
    const time = clock();
    const log = new EventLog({ windowMs: 100, maxBytes: 1000 }, time.now);
    log.append('x');
    time.advance(101);

    expect(log.since(0)).toEqual({ covered: false });
  });

  it('does not cover a client ahead of the log, as after a host restart', () => {
    const log = new EventLog(LIMITS, () => 0);
    log.append('a');

    expect(log.since(9)).toEqual({ covered: false });
  });

  it('counts bytes, not characters', () => {
    const log = new EventLog({ windowMs: LIMITS.windowMs, maxBytes: 5 }, () => 0);
    log.append('ààà');

    expect(log.since(0)).toEqual({ covered: false });
  });
});

describe('numbered messages', () => {
  it('puts the number in front of a JSON message and takes it out again untouched', () => {
    const text = JSON.stringify({ kind: 'edited', ok: true, written: 'a "b" \n c' });

    expect(unseq(seqText(7, text))).toEqual({ seq: 7, text });
    expect(unseq(seqText(8, '{}'))).toEqual({ seq: 8, text: '{}' });
  });

  it('leaves a message that was never numbered as it is', () => {
    expect(unseq('{"kind":"x"}')).toEqual({ seq: null, text: '{"kind":"x"}' });
    expect(unseq('not json')).toEqual({ seq: null, text: 'not json' });
  });
});

describe('a client that attaches, leaves and comes back', () => {
  const ready = (over: object = {}) => ({ kind: AttachKind.Ready, version: ATTACH_VERSION, session: 's1', mode: Resume.Fresh, seq: 0, ...over });

  it('asks for what it missed with the session and the last number it saw', () => {
    const client = new AttachClient();
    expect(client.hello()).toEqual({ kind: AttachKind.Hello, version: ATTACH_VERSION });

    client.ready(ready());
    client.heard(seqText(1, '{"a":1}'));
    client.heard(seqText(2, '{"a":2}'));

    expect(client.hello()).toEqual({ kind: AttachKind.Hello, version: ATTACH_VERSION, session: 's1', seq: 2 });
  });

  it('delivers each message once and in order, dropping a number it has already seen', () => {
    const client = new AttachClient();
    client.ready(ready());

    expect(client.heard(seqText(1, '{"a":1}'))).toEqual({ deliver: '{"a":1}' });
    expect(client.heard(seqText(1, '{"a":1}'))).toEqual({ deliver: null });
    expect(client.heard(seqText(2, '{"a":2}'))).toEqual({ deliver: '{"a":2}' });
    expect(client.heard('{"kind":"live"}')).toEqual({ deliver: '{"kind":"live"}' });
  });

  it('drops what the host says before it answers the hello, since the answer decides what the client must keep', () => {
    const client = new AttachClient();
    client.hello();

    expect(client.heard('{"kind":"early"}')).toEqual({ deliver: null });

    client.ready(ready({ mode: Resume.Fresh }));

    expect(client.heard('{"kind":"late"}')).toEqual({ deliver: '{"kind":"late"}' });
  });

  it('says what happened on a resume: nothing to redo after events, state to rebuild after a snapshot', () => {
    const client = new AttachClient();
    client.ready(ready());

    expect(client.ready(ready({ mode: Resume.Events, seq: 5 }))).toEqual({ outcome: Outcome.Resumed });
    expect(client.ready(ready({ mode: Resume.Snapshot, seq: 9 }))).toEqual({ outcome: Outcome.Rebuild });
    expect(client.hello()).toMatchObject({ seq: 9 });
  });

  it('after a snapshot starts again from the number the host gave, so numbers from before do not hide new messages', () => {
    const client = new AttachClient();
    client.ready(ready());
    client.heard(seqText(40, '{}'));
    client.ready(ready({ mode: Resume.Snapshot, seq: 3, session: 's2' }));

    expect(client.heard(seqText(4, '{"after":1}'))).toEqual({ deliver: '{"after":1}' });
    expect(client.hello()).toMatchObject({ session: 's2', seq: 4 });
  });

  it('tells the user to update a host that is too old, from its answer or from its silence', () => {
    expect(new AttachClient(ATTACH_VERSION + VERSIONS_BEHIND + 1).ready(ready({ version: ATTACH_VERSION }))).toEqual({ outcome: Outcome.UpdateHost });
    expect(new AttachClient().refused({ kind: AttachKind.Refused, reason: Refusal.UpdateHost })).toEqual({ outcome: Outcome.UpdateHost });
    expect(new AttachClient().silent()).toEqual({ outcome: Outcome.UpdateHost });
  });

  it('tells the user to update itself when the host refuses it as too old', () => {
    expect(new AttachClient().refused({ kind: AttachKind.Refused, reason: Refusal.UpdateClient })).toEqual({ outcome: Outcome.UpdateClient });
  });
});
