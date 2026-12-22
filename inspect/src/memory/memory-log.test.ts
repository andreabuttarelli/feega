import { describe, expect, it } from 'vitest';
import { OpKind, noteKey } from './memory-ops';
import { By, Scope, Status, ownedBy, parseLog, pendingOf, lineOf, recentOf, type Change, type Decision } from './memory-log';

const change = (over: Partial<Change> = {}): Change => ({ type: 'change', id: 'c1', at: 1, scope: Scope.Agent, agent: 'designer', chat: 'chat-1', by: By.Agent, op: OpKind.Remember, text: 'a note', match: null, status: Status.Applied, taint: null, wrote: 'a note', removed: null, note: null, ...over });

const decision = (over: Partial<Decision> = {}): Decision => ({ type: 'decision', id: 'c1', at: 2, status: Status.Approved, wrote: 'a note', removed: null, note: null, ...over });

describe('the log file', () => {
  it('reads back what it wrote, one entry per line', () => {
    const entries = [change(), decision()];

    expect(parseLog(entries.map(lineOf).join(''))).toEqual(entries);
  });

  it('skips a line that is not an entry, such as one broken by a merge', () => {
    const text = `${lineOf(change())}<<<<<<< HEAD\nnot json\n{"type":"other"}\n${lineOf(change({ id: 'c2' }))}`;

    expect(parseLog(text).map((entry) => entry.id)).toEqual(['c1', 'c2']);
  });
});

describe('ownedBy', () => {
  it('holds the notes an agent wrote in a place', () => {
    const owned = ownedBy([change()], Scope.Agent, 'designer');

    expect(owned.has(noteKey('a note'))).toBe(true);
  });

  it('does not hold notes of another agent or of the shared file', () => {
    const entries = [change()];

    expect(ownedBy(entries, Scope.Agent, 'growth').size).toBe(0);
    expect(ownedBy(entries, Scope.Shared, null).size).toBe(0);
  });

  it('follows an update: the old note is no longer the agent\'s, the new one is', () => {
    const entries = [change(), change({ id: 'c2', op: OpKind.Update, wrote: 'newer', removed: 'a note' })];

    const owned = ownedBy(entries, Scope.Agent, 'designer');

    expect(owned.has(noteKey('a note'))).toBe(false);
    expect(owned.has(noteKey('newer'))).toBe(true);
  });

  it('counts a pending change only once the user approved it', () => {
    const pending = change({ status: Status.Pending, wrote: null });

    expect(ownedBy([pending], Scope.Agent, 'designer').size).toBe(0);
    expect(ownedBy([pending, decision()], Scope.Agent, 'designer').has(noteKey('a note'))).toBe(true);
    expect(ownedBy([pending, decision({ status: Status.Rejected, wrote: null })], Scope.Agent, 'designer').size).toBe(0);
  });
});

describe('pendingOf', () => {
  it('lists changes waiting for the user and drops the ones decided', () => {
    const waiting = change({ id: 'w', status: Status.Pending });
    const settled = change({ id: 's', status: Status.Pending });

    const out = pendingOf([waiting, settled, decision({ id: 's' })]);

    expect(out.map((entry) => entry.id)).toEqual(['w']);
  });
});

describe('recentOf', () => {
  it('lists the latest changes, newest first, each in one line with who did it', () => {
    const entries = [change({ id: 'a', at: 1, text: 'first' }), change({ id: 'b', at: 2, op: OpKind.Forget, text: null, match: 'old note', wrote: null, removed: 'old note' }), change({ id: 'c', at: 3, by: By.User, op: OpKind.Edit, text: null, wrote: null, note: '+2 -1 lines' })];

    const rows = recentOf(entries, 2);

    expect(rows.map((row) => row.id)).toEqual(['c', 'b']);
    expect(rows[0]).toMatchObject({ by: By.User, line: 'edited by hand: +2 -1 lines' });
    expect(rows[1].line).toBe('forgot "old note"');
  });

  it('says remembered and updated with the words', () => {
    const rows = recentOf([change({ id: 'a', at: 1 }), change({ id: 'b', at: 2, op: OpKind.Update, match: 'fri', text: 'thursdays' })], 5);

    expect(rows.map((row) => row.line)).toEqual(['updated "fri" to "thursdays"', 'remembered "a note"']);
  });

  it('shows the answer of the user on a change that was waiting', () => {
    const rows = recentOf([change({ id: 'a', status: Status.Pending, taint: 'it read the web' }), decision({ id: 'a', status: Status.Rejected })], 5);

    expect(rows[0].status).toBe(Status.Rejected);
  });

  it('shows a change still waiting as pending and a refusal with its reason', () => {
    const rows = recentOf([change({ id: 'a', at: 1, status: Status.Pending }), change({ id: 'b', at: 2, status: Status.Refused, note: 'The user wrote or edited that note.' })], 5);

    expect(rows.map((row) => row.status)).toEqual([Status.Refused, Status.Pending]);
    expect(rows[0].line).toContain('The user wrote or edited that note.');
  });
});
