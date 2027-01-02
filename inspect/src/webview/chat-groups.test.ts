import { describe, expect, it } from 'vitest';
import { ChatState } from './project-menu';
import { SceneRowKind, type SceneChat } from './scene-rows';
import { ChatRailOp, RECENT_DAYS, RECENT_MS, applyChatRail, cleanRail, emptyRail, railChangeOf, railRows, splitRecent, type ChatRail } from './chat-groups';

const newerIds = () => {
  let n = 0;

  return () => `group-${++n}`;
};

const group = (id: string, chats: string[], name: string | null = null) => ({ id, name, chats });

const rail = (groups: ChatRail['groups'] = [], pins: string[] = []): ChatRail => ({ groups, pins });

const chat = (id: string, over: Partial<SceneChat> = {}): SceneChat => ({
  project: 'shop',
  chat: id,
  title: id,
  updatedAt: 1,
  state: ChatState.Idle,
  icon: null,
  ...over
});

describe('chat rail rules', () => {
  it('puts a chat in a group at an index and drops its own pin', () => {
    const before = rail([group('g1', ['a', 'b'])], ['d', 'g1']);
    const next = applyChatRail(before, { op: ChatRailOp.Put, chat: 'd', group: 'g1', at: 1 }, newerIds());

    expect(next?.groups).toEqual([group('g1', ['a', 'd', 'b'])]);
    expect(next?.pins).toEqual(['g1']);
  });

  it('moves a chat to another group and dissolves the old one', () => {
    const before = rail(
      [group('g1', ['a', 'b']), group('g2', ['c', 'd'])],
      ['g1', 'g2']
    );
    const next = applyChatRail(before, { op: ChatRailOp.Put, chat: 'a', group: 'g2' }, newerIds());

    expect(next?.groups).toEqual([group('g2', ['c', 'd', 'a'])]);
    expect(next?.pins).toEqual(['b', 'g2']);
  });

  it('joins two chats into the target group, or makes one group in the target place', () => {
    const grouped = rail([group('g1', ['a', 'b'])], ['g1']);
    const joined = applyChatRail(grouped, { op: ChatRailOp.Join, chat: 'c', target: 'a' }, newerIds());

    expect(joined?.groups).toEqual([group('g1', ['a', 'b', 'c'])]);
    expect(joined?.pins).toEqual(['g1']);

    const before = rail([], ['x', 'target', 'y']);
    const fresh = applyChatRail(before, { op: ChatRailOp.Join, chat: 'c', target: 'target' }, newerIds());

    expect(fresh?.groups).toEqual([group('group-1', ['target', 'c'])]);
    expect(fresh?.pins).toEqual(['x', 'group-1', 'y']);
  });

  it('takes a chat out of a group and dissolves a group left with one chat', () => {
    const before = rail([group('g1', ['a', 'b'])], ['g1']);
    const next = applyChatRail(before, { op: ChatRailOp.TakeOut, chat: 'a' }, newerIds());

    expect(next?.groups).toEqual([]);
    expect(next?.pins).toEqual(['b']);
  });

  it('keeps a group of three when one chat leaves', () => {
    const before = rail([group('g1', ['a', 'b', 'c'])], ['g1']);
    const next = applyChatRail(before, { op: ChatRailOp.TakeOut, chat: 'a' }, newerIds());

    expect(next?.groups).toEqual([group('g1', ['b', 'c'])]);
    expect(next?.pins).toEqual(['g1']);
  });

  it('reorders inside a group, renames it, and ungroups it', () => {
    const before = rail([group('g1', ['a', 'b', 'c'])], ['g1']);
    const reordered = applyChatRail(before, { op: ChatRailOp.Reorder, group: 'g1', chat: 'c', at: 0 }, newerIds());
    expect(reordered?.groups[0]?.chats).toEqual(['c', 'a', 'b']);

    const renamed = applyChatRail(reordered!, { op: ChatRailOp.Rename, group: 'g1', name: '  work  ' }, newerIds());
    expect(renamed?.groups[0]?.name).toBe('work');

    const cleared = applyChatRail(renamed!, { op: ChatRailOp.Rename, group: 'g1', name: '   ' }, newerIds());
    expect(cleared?.groups[0]?.name).toBeNull();

    const ungrouped = applyChatRail(cleared!, { op: ChatRailOp.Ungroup, group: 'g1' }, newerIds());
    expect(ungrouped).toEqual(emptyRail());
  });

  it('pins, unpins and reorders pins', () => {
    const before = rail([], ['a', 'b']);
    const pinned = applyChatRail(before, { op: ChatRailOp.Pin, id: 'c', at: 1 }, newerIds());
    expect(pinned?.pins).toEqual(['a', 'c', 'b']);

    const moved = applyChatRail(pinned!, { op: ChatRailOp.ReorderPins, id: 'c', at: 2 }, newerIds());
    expect(moved?.pins).toEqual(['a', 'b', 'c']);

    const unpinned = applyChatRail(moved!, { op: ChatRailOp.Unpin, id: 'b' }, newerIds());
    expect(unpinned?.pins).toEqual(['a', 'c']);
  });

  it('returns null when nothing changes', () => {
    const before = rail([group('g1', ['a', 'b'])], ['g1']);
    const ids = newerIds();

    expect(applyChatRail(before, { op: ChatRailOp.Rename, group: 'g1', name: null }, ids)).toBeNull();
    expect(applyChatRail(before, { op: ChatRailOp.Reorder, group: 'g1', chat: 'a', at: 0 }, ids)).toBeNull();
    expect(applyChatRail(before, { op: ChatRailOp.Pin, id: 'g1' }, ids)).toBeNull();
    expect(applyChatRail(before, { op: ChatRailOp.Unpin, id: 'missing' }, ids)).toBeNull();
    expect(applyChatRail(before, { op: ChatRailOp.Forget, chats: [] }, ids)).toBeNull();
  });

  it('forgets only the chats named explicitly', () => {
    const before = rail([group('g1', ['a', 'b'])], ['g1', 'c']);
    const next = applyChatRail(before, { op: ChatRailOp.Forget, chats: ['a'] }, newerIds());

    expect(next?.groups).toEqual([]);
    expect(next?.pins).toEqual(['b', 'c']);
    expect(applyChatRail(before, { op: ChatRailOp.Forget, chats: ['never-seen'] }, newerIds())).toBeNull();
    expect(applyChatRail(before, { op: ChatRailOp.Forget, chats: ['a'] }, newerIds())?.groups).toEqual([]);
  });

  it('cleans broken saved data without crashing', () => {
    expect(cleanRail(null)).toEqual(emptyRail());
    expect(cleanRail('nope')).toEqual(emptyRail());
    expect(cleanRail({ groups: 'no', pins: 3 })).toEqual(emptyRail());

    const dirty = {
      groups: [
        { id: 'g1', name: '  one  ', chats: ['a', 'a', 'b', 7] },
        { id: 'g1', name: 'dup', chats: ['c', 'd'] },
        { id: 'g2', name: 4, chats: ['b', 'c'] },
        { id: 'g3', name: 'tiny', chats: ['single'] },
        { id: 'g4', name: '', chats: ['e', 'f', 'x'] },
        null
      ],
      pins: ['g1', 'a', 'e', 'x', 'x', 'g3', 'a', 5]
    };
    const cleaned = cleanRail(dirty);

    expect(cleaned).toEqual({
      groups: [
        { id: 'g1', name: 'one', chats: ['a', 'b'] },
        { id: 'g4', name: null, chats: ['e', 'f', 'x'] }
      ],
      pins: ['g1', 'single']
    });
  });
});

describe('rail rows', () => {
  const chats = [
    chat('a', { project: 'shop', updatedAt: 9 }),
    chat('b', { project: 'blog', updatedAt: 8 }),
    chat('c', { project: 'shop', updatedAt: 7 }),
    chat('d', { project: 'blog', updatedAt: 6 })
  ];

  it('shows one saved group once across projects, unaffected by the current chat', () => {
    const saved = rail([group('g1', ['a', 'b'])]);
    const rows = railRows(chats, saved, 'a', 'shop');
    const other = railRows(chats, saved, 'c', 'shop');

    expect(rows.rest).toHaveLength(3);
    expect(rows.rest[0]?.kind).toBe(SceneRowKind.Scene);
    const first = rows.rest[0]!;
    if (first.kind !== SceneRowKind.Scene) {
      return;
    }
    expect(first.groupId).toBe('g1');
    expect(first.chats.map((one) => one.chat)).toEqual(['a', 'b']);
    expect(other.rest[0]?.kind).toBe(SceneRowKind.Scene);
    expect(other.rest[0]?.kind === SceneRowKind.Scene && other.rest[0].chats.map((one) => one.chat)).toEqual(['a', 'b']);
  });

  it('keeps rows in the saved pin order and the rest by newest', () => {
    const saved = rail([group('g1', ['a', 'b'])], ['d', 'g1']);
    const rows = railRows(chats, saved, 'c', 'shop');

    expect(rows.pinned.map((row) => (row.kind === SceneRowKind.Chat ? row.chat.chat : row.groupId))).toEqual(['d', 'g1']);
    expect(rows.rest.map((row) => (row.kind === SceneRowKind.Chat ? row.chat.chat : row.groupId))).toEqual(['c']);
  });

  it('still shows a saved group with one visible chat, with its name and order', () => {
    const saved = rail([group('g0', ['z', 'y']), group('g1', ['a', 'b'], 'team')], ['z']);
    const rows = railRows(chats.filter((one) => one.chat !== 'b'), saved, null, 'shop');
    const one = rows.rest.find((row) => row.kind === SceneRowKind.Scene && row.groupId === 'g1');

    expect(one?.kind).toBe(SceneRowKind.Scene);
    if (one?.kind !== SceneRowKind.Scene) {
      return;
    }
    expect(one.chats.map((chat) => chat.chat)).toEqual(['a']);
    expect(one.name).toBe('team');
    expect(one.order).toBe(1);
    expect(rows.rest.find((row) => row.kind === SceneRowKind.Chat && row.chat.chat === 'b')).toBeUndefined();
  });
});

describe('the recent rule', () => {
  const DAY = 24 * 60 * 60 * 1000;
  const now = 10 * DAY;
  const at = (id: string, days: number, over: Partial<SceneChat> = {}): SceneChat => chat(id, { updatedAt: now - days * DAY, ...over });

  it('keeps chats from the last 7 days and old working, waiting or current chats', () => {
    const chats = [
      at('fresh', 6.9),
      at('old', 7.1),
      at('working', 30, { state: ChatState.Working }),
      at('waiting', 30, { state: ChatState.Waiting }),
      at('current', 30)
    ];
    const rows = railRows(chats, rail([], []), 'current', 'shop').rest;
    const split = splitRecent(rows, now, 'current', 'shop');

    expect(split.recent.map((row) => (row.kind === SceneRowKind.Chat ? row.chat.chat : ''))).toEqual(['fresh', 'working', 'waiting', 'current']);
    expect(split.older.map((row) => (row.kind === SceneRowKind.Chat ? row.chat.chat : ''))).toEqual(['old']);
  });

  it('moves a whole group on its newest chat and keeps pinned groups out of older', () => {
    const chats = [chat('a', { project: 'shop', updatedAt: now - 20 * DAY }), chat('b', { project: 'blog', updatedAt: now - 2 * DAY }), chat('c', { project: 'shop', updatedAt: now - 30 * DAY }), chat('d', { project: 'shop', updatedAt: now - 30 * DAY }), at('fresh', 1)];
    const saved = rail([group('g1', ['a', 'b'], 'mixed'), group('g2', ['c', 'd'])], []);
    const rows = railRows(chats, saved, null, 'shop');
    const split = splitRecent(rows.rest, now, null, 'shop');

    expect(split.recent.filter((row) => row.kind === SceneRowKind.Scene).map((row) => row.kind === SceneRowKind.Scene && row.groupId)).toEqual(['g1']);
    expect(split.older.map((row) => (row.kind === SceneRowKind.Scene ? row.groupId : row.chat.chat))).toEqual(['g2']);
    expect(railRows(chats, rail(saved.groups, ['g2']), null, 'shop').pinned.map((row) => row.kind === SceneRowKind.Scene && row.groupId)).toEqual(['g2']);
  });

  it('has one constant for the seven days', () => {
    expect(RECENT_DAYS).toBe(7);
    expect(RECENT_MS).toBe(7 * DAY);
  });
});

describe('an open group', () => {
  const rail = { groups: [{ id: 'g1', name: null, chats: ['a', 'b'] }], pins: [] };
  const act = (from: ChatRail, op: string) => applyChatRail(from, railChangeOf(JSON.stringify({ op, group: 'g1' }))!, () => 'new');

  it('stays open for every project and after a restart, until it is closed', () => {
    const open = act(rail, 'unfold')!;

    expect(cleanRail(JSON.parse(JSON.stringify(open))).groups[0]).toMatchObject({ id: 'g1', open: true });
    expect(act(open, 'fold')).toEqual(rail);
  });
});
