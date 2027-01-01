import { describe, expect, it } from 'vitest';
import { ItemKind, NO_PROJECT, type Thread } from '../transport/types';
import { keptChatId, type KeptChatRow, type KeptTurn } from './kept-chats';
import { keptThreadOf, keptTurnsToItems, keptUuidOfChat, mergeKept, pairKeptTurns, withKeptTurns } from './kept-list';

const P1 = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const U1 = '11111111-2222-4333-8444-555555555555';
const U2 = '22222222-2222-4333-8444-555555555555';

const machine = (overrides: Partial<Thread> = {}): Thread => ({
  id: `cloud-${P1}|m1`,
  agent: 'feega',
  title: 'Machine chat',
  last: 'done',
  updatedAt: 2000,
  running: false,
  project: 'demo',
  ...overrides
});

const kept = (overrides: Partial<KeptChatRow> = {}): KeptChatRow => ({
  id: U1,
  title: 'Kept chat',
  agentName: 'feega',
  machineChat: null,
  createdBy: 'user-1',
  updatedAt: new Date(3000).toISOString(),
  pending: 1,
  ...overrides
});

describe('merging kept chats with machine chats', () => {
  it('places kept chats newest first alongside machine chats', () => {
    const merged = mergeKept([machine({ updatedAt: 2000 })], [{ project: P1, name: 'demo', rows: [kept({ updatedAt: new Date(5000).toISOString() })] }]);

    expect(merged.map((row) => row.id)).toEqual([keptChatId(P1, U1), `cloud-${P1}|m1`]);
  });

  it('drops duplicate kept chat when its machine chat is present', () => {
    const rows = [kept({ id: U1, machineChat: `cloud-${P1}|m1`, updatedAt: new Date(1000).toISOString() })];
    const merged = mergeKept([machine({ updatedAt: 2000 })], [{ project: P1, name: 'demo', rows }]);

    expect(merged).toHaveLength(1);
    expect(merged[0].id).toBe(`cloud-${P1}|m1`);
    expect(merged[0].updatedAt).toBe(2000);
  });

  it('uses the newer timestamp when a moved kept chat has newer turns', () => {
    const rows = [kept({ id: U1, machineChat: `cloud-${P1}|m1`, updatedAt: new Date(9000).toISOString() })];
    const merged = mergeKept([machine({ id: `cloud-${P1}|m1`, updatedAt: 2000 }), machine({ id: `cloud-${P1}|m2`, updatedAt: 5000 })], [{ project: P1, name: 'demo', rows }]);

    expect(merged.map((row) => row.id)).toEqual([`cloud-${P1}|m1`, `cloud-${P1}|m2`]);
    expect(merged[0].updatedAt).toBe(9000);
  });

  it('matches a machine chat stored as a bare local id', () => {
    const rows = [kept({ id: U1, machineChat: 'm1', updatedAt: new Date(4000).toISOString() })];
    const merged = mergeKept([machine({ id: `cloud-${P1}|m1`, updatedAt: 2000 })], [{ project: P1, name: 'demo', rows }]);

    expect(merged).toHaveLength(1);
    expect(merged[0].id).toBe(`cloud-${P1}|m1`);
  });

  it('keeps a moved chat using its machine chat id when the machine is off', () => {
    const rows = [kept({ id: U2, machineChat: `cloud-${P1}|offline-1`, updatedAt: new Date(4000).toISOString() })];
    const merged = mergeKept([], [{ project: P1, name: NO_PROJECT, rows }]);

    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({ id: `cloud-${P1}|offline-1`, project: NO_PROJECT, free: true, agent: 'feega' });
  });

  it('merges two kept rows pointing to the same machine chat into one row', () => {
    const rows = [
      kept({ id: U1, machineChat: `cloud-${P1}|same-1`, updatedAt: new Date(2000).toISOString() }),
      kept({ id: U2, machineChat: 'same-1', updatedAt: new Date(5000).toISOString() })
    ];
    const merged = mergeKept([], [{ project: P1, name: 'demo', rows }]);

    expect(merged).toHaveLength(1);
    expect(merged[0].id).toBe(`cloud-${P1}|same-1`);
    expect(merged[0].updatedAt).toBe(5000);
  });

  it('builds a thread row from a kept chat row', () => {
    const row = keptThreadOf(P1, 'demo', kept({ id: U1, title: 'Hi', agentName: null, updatedAt: new Date(1234).toISOString() }));

    expect(row).toEqual({
      id: keptChatId(P1, U1),
      agent: 'feega',
      title: 'Hi',
      last: '',
      updatedAt: 1234,
      createdAt: 1234,
      running: false,
      project: 'demo'
    });
  });

  it('finds the kept uuid by full or bare machine chat id', () => {
    const full = [{ project: P1, name: 'demo', rows: [kept({ id: U1, machineChat: `cloud-${P1}|m1` })] }];
    const bare = [{ project: P1, name: 'demo', rows: [kept({ id: U2, machineChat: 'm1' })] }];

    expect(keptUuidOfChat(full, `cloud-${P1}|m1`)).toBe(U1);
    expect(keptUuidOfChat(bare, `cloud-${P1}|m1`)).toBe(U2);
  });

  it('returns no kept uuid when no kept row points to the machine chat', () => {
    const groups = [{ project: P1, name: 'demo', rows: [kept({ id: U1, machineChat: null })] }];

    expect(keptUuidOfChat(groups, `cloud-${P1}|m1`)).toBeNull();
  });
});

describe('converting kept turns', () => {
  const turn = (mid: string, role: 'user' | 'assistant', text: string, moved = false): KeptTurn => ({
    mid,
    role,
    text,
    authorId: 'u1',
    createdAt: '2026-01-01T00:00:00Z',
    moved
  });

  it('converts turns to thread items preserving user mids', () => {
    const items = keptTurnsToItems([turn('m1', 'user', 'question'), turn('m1:a', 'assistant', 'answer')]);

    expect(items).toEqual([
      { kind: ItemKind.User, text: 'question', context: null, mids: ['m1'] },
      { kind: ItemKind.Agent, text: 'answer' }
    ]);
  });

  it('pairs only unmoved turns in order for adopt', () => {
    const pairs = pairKeptTurns([
      turn('m0', 'user', 'old q', true),
      turn('m0:a', 'assistant', 'old a', true),
      turn('m1', 'user', 'new q', false),
      turn('m1:a', 'assistant', 'new a', false),
      turn('m2', 'user', 'orphan q', false)
    ]);

    expect(pairs).toEqual([{ mid: 'm1', text: 'new q', reply: 'new a', mids: ['m1', 'm1:a'] }]);
  });

  it('pairs quick messages by mid instead of neighbours', () => {
    const turns = [
      turn('m1', 'user', 'q1'),
      turn('m2', 'user', 'q2'),
      turn('m2:a', 'assistant', 'a2'),
      turn('m1:a', 'assistant', 'a1')
    ];

    expect(pairKeptTurns(turns)).toEqual([
      { mid: 'm1', text: 'q1', reply: 'a1', mids: ['m1', 'm1:a'] },
      { mid: 'm2', text: 'q2', reply: 'a2', mids: ['m2', 'm2:a'] }
    ]);
    expect(keptTurnsToItems(turns)).toEqual([
      { kind: ItemKind.User, text: 'q1', context: null, mids: ['m1'] },
      { kind: ItemKind.Agent, text: 'a1' },
      { kind: ItemKind.User, text: 'q2', context: null, mids: ['m2'] },
      { kind: ItemKind.Agent, text: 'a2' }
    ]);
  });

  it('appends unmoved kept turns missing from machine history', () => {
    const history = [
      { kind: ItemKind.User as const, text: 'q0', context: null, mids: ['m0'] },
      { kind: ItemKind.Agent as const, text: 'a0' }
    ];
    const turns = [
      turn('m0', 'user', 'q0', false),
      turn('m0:a', 'assistant', 'a0', false),
      turn('m1', 'user', 'q1', true),
      turn('m1:a', 'assistant', 'a1', true),
      turn('m2', 'user', 'q2', false),
      turn('m2:a', 'assistant', 'a2', false)
    ];

    expect(withKeptTurns(history, turns)).toEqual([
      ...history,
      { kind: ItemKind.User, text: 'q2', context: null, mids: ['m2'] },
      { kind: ItemKind.Agent, text: 'a2' }
    ]);
    expect(withKeptTurns([], turns)).toEqual(keptTurnsToItems(turns));
  });

  it('keeps live items that arrived after history when kept turns arrive late', () => {
    const history = [
      { kind: ItemKind.User as const, text: 'q0', context: null, mids: ['m0'] },
      { kind: ItemKind.Agent as const, text: 'a0' }
    ];
    const live = [
      { kind: ItemKind.User as const, text: 'live', context: null, mids: ['m9'] },
      { kind: ItemKind.Agent as const, text: 'live reply' }
    ];
    const turns = [
      turn('m0', 'user', 'q0'),
      turn('m0:a', 'assistant', 'a0'),
      turn('m2', 'user', 'q2'),
      turn('m2:a', 'assistant', 'a2')
    ];

    expect(withKeptTurns([...history, ...live], turns)).toEqual([
      ...history,
      ...live,
      { kind: ItemKind.User, text: 'q2', context: null, mids: ['m2'] },
      { kind: ItemKind.Agent, text: 'a2' }
    ]);
  });
});
