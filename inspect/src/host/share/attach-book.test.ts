import { describe, expect, it } from 'vitest';
import { Resume, type LogLimits } from '../../../../packages/share-protocol/src/attach';
import { attachBook } from './attach-book';

const LIMITS: LogLimits = { windowMs: 600_000, maxBytes: 1024 };

const book = (over: { perUser?: number } = {}) => {
  let ids = 0;

  return attachBook({ limits: LIMITS, now: () => 0, id: () => `s${++ids}`, perUser: over.perUser ?? 8 });
};

describe('the attach book', () => {
  it('gives a client with no session a fresh one', () => {
    const plan = book().attach('ada', {});

    expect(plan).toMatchObject({ mode: Resume.Fresh, events: [] });
    expect(plan.session.session).toBe('s1');
  });

  it('gives back exactly what the client missed when it returns with its last number', () => {
    const sessions = book();
    const first = sessions.attach('ada', {}).session;
    ['a', 'b', 'c'].forEach((text) => first.log.append(text));

    const back = sessions.attach('ada', { session: first.session, seq: 1 });

    expect(back.mode).toBe(Resume.Events);
    expect(back.session).toBe(first);
    expect(back.events).toEqual([{ seq: 2, text: 'b' }, { seq: 3, text: 'c' }]);
  });

  it('sends a snapshot, on a new session, when the log no longer covers the client', () => {
    const sessions = book();
    const first = sessions.attach('ada', {}).session;
    for (let at = 0; at < 10; at += 1) {
      first.log.append('x'.repeat(200));
    }

    const back = sessions.attach('ada', { session: first.session, seq: 1 });

    expect(back.mode).toBe(Resume.Snapshot);
    expect(back.session).not.toBe(first);
    expect(back.events).toEqual([]);
    expect(sessions.find(first.session, 'ada')).toBeUndefined();
  });

  it('sends a snapshot when it does not know the session, as after a host restart', () => {
    const plan = book().attach('ada', { session: 'gone', seq: 12 });

    expect(plan.mode).toBe(Resume.Snapshot);
  });

  it('never gives one member the session of another', () => {
    const sessions = book();
    const mine = sessions.attach('ada', {}).session;
    mine.log.append('private');

    const theirs = sessions.attach('bob', { session: mine.session, seq: 0 });

    expect(theirs.mode).toBe(Resume.Snapshot);
    expect(theirs.events).toEqual([]);
    expect(sessions.find(mine.session, 'ada')).toBe(mine);
  });

  it('never resumes a session that was an owner', () => {
    const sessions = book();
    const owned = sessions.attach('ada', {}).session;
    owned.ownerSeen = true;

    expect(sessions.attach('ada', { session: owned.session, seq: 0 }).mode).toBe(Resume.Snapshot);
  });

  it('keeps at most a few sessions per member, forgetting the oldest first', () => {
    const sessions = book({ perUser: 2 });
    const first = sessions.attach('ada', {}).session;
    sessions.attach('ada', {});
    sessions.attach('ada', {});

    expect(sessions.find(first.session, 'ada')).toBeUndefined();
    expect(sessions.count('ada')).toBe(2);
  });

  it('keeps the last message of each live kind, to say again what is true now', () => {
    const session = book().attach('ada', {}).session;
    session.live.set('peers', 'one');
    session.live.set('peers', 'two');

    expect([...session.live.values()]).toEqual(['two']);
  });
});
