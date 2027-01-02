import { describe, expect, it } from 'vitest';
import type { Rail, Thread } from '../transport/types';
import { arranged, folded } from './chat-rail';
import type { HomeRow } from './home-chats';
import { ChatStatus } from './status';

const row = (id: string, over: Partial<Thread> = {}): HomeRow => ({
  thread: { id, agent: 'claude', title: id, last: '', updatedAt: 1, running: false, project: 'site', ...over },
  status: ChatStatus.Idle,
  line: ''
});

const rail = (groups: Rail['groups'], pins: string[] = []): Rail => ({ groups, pins });

const ids = (entries: ReturnType<typeof arranged>): string[] => entries.map((entry) => (entry.kind === 'group' ? `group:${entry.id}` : entry.row.thread.id));

describe('arranged', () => {
  it('keeps the order it was given when there is no rail', () => {
    const rows = [row('b'), row('a')];

    expect(arranged(rows, null)).toEqual([
      { kind: 'chat', row: rows[0], pinned: false },
      { kind: 'chat', row: rows[1], pinned: false }
    ]);
  });

  it('puts pinned chats first, in the order of the pins', () => {
    const rows = [row('a'), row('b'), row('c')];
    const entries = arranged(rows, rail([], ['c', 'a']));

    expect(ids(entries)).toEqual(['c', 'a', 'b']);
    expect(entries.map((entry) => entry.pinned)).toEqual([true, true, false]);
  });

  it('puts a pinned group first in the order of the pins, with its chats in the group order', () => {
    const rows = [row('a'), row('b'), row('c')];
    const entries = arranged(rows, rail([{ id: 'g', name: 'Pair', chats: ['b', 'a'] }], ['g', 'c']));

    expect(ids(entries)).toEqual(['group:g', 'c']);
    expect(entries[0]).toMatchObject({ kind: 'group', id: 'g', name: 'Pair', pinned: true });
    expect(entries[0].kind === 'group' && entries[0].rows.map((each) => each.thread.id)).toEqual(['b', 'a']);
    expect(entries[1]).toMatchObject({ kind: 'chat', pinned: true });
  });

  it('puts a group at the place of its first chat and orders its chats as the group says', () => {
    const rows = [row('a'), row('b'), row('c'), row('d')];
    const entries = arranged(rows, rail([{ id: 'g', name: 'Pair', chats: ['d', 'b'] }]));

    expect(ids(entries)).toEqual(['a', 'group:g', 'c']);
    expect(entries[1].kind === 'group' && entries[1].rows.map((each) => each.thread.id)).toEqual(['d', 'b']);
  });

  it('shows chats of a group with fewer than two chats present as plain chats', () => {
    const rows = [row('a'), row('b')];
    const entries = arranged(rows, rail([{ id: 'g', name: 'Pair', chats: ['a', 'gone'] }]));

    expect(ids(entries)).toEqual(['a', 'b']);
    expect(entries.every((entry) => entry.kind === 'chat')).toBe(true);
  });

  it('keeps chats listed in no group single, after the groups', () => {
    const rows = [row('a'), row('b'), row('c')];
    const entries = arranged(rows, rail([{ id: 'g', name: null, chats: ['a', 'b'] }]));

    expect(ids(entries)).toEqual(['group:g', 'c']);
  });

  it('names an unnamed group after its chats, as the computer does', () => {
    const rows = [row('a', { persona: 'Beatrice' }), row('b', { persona: 'Carlo' })];
    const entries = arranged(rows, rail([{ id: 'g', name: null, chats: ['a', 'b'] }]));

    expect(entries[0]).toMatchObject({ kind: 'group', name: 'a, b' });
  });

  it('reads the raw id of a chat of another project', () => {
    const rows = [row('away:k:c1'), row('b')];
    const entries = arranged(rows, rail([{ id: 'g', name: 'Pair', chats: ['c1', 'b'] }]));

    expect(ids(entries)).toEqual(['group:g']);
    expect(entries[0].kind === 'group' && entries[0].rows.map((each) => each.thread.id)).toEqual(['away:k:c1', 'b']);
  });

  it('ignores pins and chats the phone does not have, and keeps a chat in one group only', () => {
    const rows = [row('a'), row('b'), row('c')];
    const entries = arranged(
      rows,
      rail(
        [
          { id: 'one', name: 'One', chats: ['a', 'b'] },
          { id: 'two', name: 'Two', chats: ['a', 'b', 'c'] }
        ],
        ['missing']
      )
    );

    expect(ids(entries)).toEqual(['group:one', 'c']);
  });
});

describe('folded', () => {
  const DAY = 24 * 60 * 60 * 1000;
  const now = 30 * DAY;

  it('puts away what is idle for more than seven days, and counts each chat of a group', () => {
    const rows = [row('new', { updatedAt: now - DAY }), row('old', { updatedAt: now - 8 * DAY }), row('pin', { updatedAt: now - 9 * DAY }), row('g1', { updatedAt: now - 9 * DAY }), row('g2', { updatedAt: now - 9 * DAY })];
    const { recent, older, olderChats } = folded(arranged(rows, rail([{ id: 'g', name: 'Old pair', chats: ['g1', 'g2'] }], ['pin'])), now);

    expect(recent.map((entry) => (entry.kind === 'chat' ? entry.row.thread.id : entry.id))).toEqual(['pin', 'new']);
    expect(older).toHaveLength(2);
    expect(olderChats).toBe(3);
  });

  it('keeps an old chat that is working', () => {
    const busy = { ...row('busy', { updatedAt: 1 }), status: ChatStatus.Working };

    expect(folded(arranged([busy], rail([])), now).older).toEqual([]);
  });
});
