import { afterEach, describe, expect, it, vi } from 'vitest';
import { emptyRail } from './chat-groups';
import { emptySynced, merged, railOf, sameSynced, stamped, syncedOf, type SyncedRail } from './rail-sync';

const NOW = 1_700_000_000_000;
const DAY = 24 * 60 * 60 * 1000;

afterEach(() => {
  vi.useRealTimers();
});

describe('the synced chat rail', () => {
  it('stamps only what changed and marks what went away', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const first = stamped(null, { groups: [{ id: 'g1', name: 'Work', chats: ['a', 'b'] }], pins: ['g1', 'c'] }, NOW);

    expect(first.groups[0]).toMatchObject({ id: 'g1', at: NOW });
    expect(first.pins.map((pin) => [pin.id, pin.order, pin.at])).toEqual([['g1', 0, NOW], ['c', 1, NOW]]);

    const second = stamped(first, { groups: [{ id: 'g1', name: 'Work', chats: ['a', 'b', 'c'] }], pins: ['g1'] }, NOW + 1000);

    expect(second.groups[0]).toMatchObject({ chats: ['a', 'b', 'c'], at: NOW + 1000 });
    expect(second.pins.find((pin) => pin.id === 'g1')?.at).toBe(NOW);
    expect(second.pins.find((pin) => pin.id === 'g1')?.gone).toBeUndefined();
    expect(second.pins.find((pin) => pin.id === 'c')).toMatchObject({ at: NOW + 1000, gone: true });
    expect(railOf(second).pins).toEqual(['g1']);
  });

  it('merges both ways to the same rail, at equal times too, and merging twice changes nothing', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const a = stamped(null, { groups: [{ id: 'g1', name: 'Alpha', chats: ['a', 'b'] }], pins: ['a'] }, NOW);
    const b = stamped(null, { groups: [{ id: 'g1', name: 'Beta', chats: ['a', 'b'] }], pins: ['b'] }, NOW);

    const left = merged(a, b);
    const right = merged(b, a);

    expect(left).toEqual(right);
    expect(merged(left, b)).toEqual(left);
    expect(sameSynced(left, right)).toBe(true);
  });

  it('keeps a removal over an older rail and revives it with a newer change', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const rail = { groups: [{ id: 'g1', name: null, chats: ['a', 'b'] }], pins: ['g1'] };
    const first = stamped(null, rail, NOW);
    const removed = stamped(first, emptyRail(), NOW + 1000);

    expect(merged(first, removed)).toEqual(removed);
    expect(railOf(merged(first, removed))).toEqual({ groups: [], pins: [] });

    const back = stamped(removed, { groups: [{ id: 'g1', name: 'back', chats: ['a', 'b'] }], pins: [] }, NOW + 2000);
    expect(railOf(merged(removed, back))).toEqual({ groups: [{ id: 'g1', name: 'back', chats: ['a', 'b'] }], pins: [] });
  });

  it('drops marks of gone items older than 30 days', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const gone = stamped(stamped(null, { groups: [{ id: 'g1', name: null, chats: ['a', 'b'] }], pins: ['g1'] }, NOW), emptyRail(), NOW + 1000);

    vi.setSystemTime(NOW + 30 * DAY + 3000);
    const pruned = merged(gone, emptySynced());

    expect(pruned).toEqual({ groups: [], pins: [] });
  });

  it('cuts a time more than a minute ahead of now back to now', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const ahead = stamped(null, { groups: [{ id: 'g1', name: 'Future', chats: ['a', 'b'] }], pins: [] }, NOW + 5 * DAY);
    expect(ahead.groups[0]?.at).toBe(NOW);

    const remote: SyncedRail = { groups: [{ id: 'g1', name: 'Future', chats: ['a', 'b'], at: NOW + 5 * DAY }], pins: [] };
    const clipped = merged(emptySynced(), remote);
    expect(clipped.groups[0]?.at).toBe(NOW);

    vi.setSystemTime(NOW + 2000);
    const local = stamped(clipped, { groups: [{ id: 'g1', name: 'Local', chats: ['a', 'b'] }], pins: [] }, NOW + 2000);
    expect(railOf(merged(clipped, local)).groups[0]?.name).toBe('Local');
  });

  it('keeps a group in place when it is renamed, ordered by when it was made', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const first = stamped(null, { groups: [{ id: 'g1', name: null, chats: ['a', 'b'] }], pins: [] }, NOW);
    const both = stamped(first, { groups: [{ id: 'g1', name: null, chats: ['a', 'b'] }, { id: 'g2', name: null, chats: ['c', 'd'] }], pins: [] }, NOW + 1000);
    const renamed = stamped(both, { groups: [{ id: 'g1', name: 'Renamed', chats: ['a', 'b'] }, { id: 'g2', name: null, chats: ['c', 'd'] }], pins: [] }, NOW + 2000);

    expect(renamed.groups.find((group) => group.id === 'g1')?.at).toBe(NOW + 2000);
    expect(merged(renamed, both).groups.map((group) => group.id)).toEqual(['g1', 'g2']);
    expect(railOf(merged(renamed, both)).groups[0]?.name).toBe('Renamed');
  });

  it('falls back to at for saved groups without a creation value, the same on every computer', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const older: SyncedRail = { groups: [{ id: 'g1', name: null, chats: ['a', 'b'], at: 100 }], pins: [] };
    const newer: SyncedRail = { groups: [{ id: 'g2', name: null, chats: ['c', 'd'], at: 200 }], pins: [] };

    expect(merged(older, newer).groups.map((group) => group.id)).toEqual(['g1', 'g2']);
    expect(merged(newer, older).groups.map((group) => group.id)).toEqual(['g1', 'g2']);
    expect(merged(older, newer)).toEqual(merged(newer, older));

    const renamed = stamped(older, { groups: [{ id: 'g1', name: 'Renamed', chats: ['a', 'b'] }], pins: [] }, 300);
    expect(merged(renamed, newer).groups.map((group) => group.id)).toEqual(['g1', 'g2']);
  });

  it('passes the rail through cleanRail and validates synced rails strictly', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const synced = stamped(null, { groups: [{ id: 'g1', name: 'Work', chats: ['a', 'b'] }, { id: 'g2', name: null, chats: ['c'] }], pins: ['g1', 'missing'] }, NOW);

    expect(railOf(synced)).toEqual({ groups: [{ id: 'g1', name: 'Work', chats: ['a', 'b'] }], pins: ['g1', 'missing'] });
    expect(syncedOf(synced)).toEqual(synced);
    expect(syncedOf({ groups: [{ id: '', name: null, chats: [], at: 1 }], pins: [] })).toBeNull();
    expect(syncedOf({ groups: [], pins: [{ id: 'p', at: 1, order: 1.5 }] })).toBeNull();
    expect(syncedOf({ groups: [], pins: [{ id: 'p', at: '1', order: 0 }] })).toBeNull();
  });
});
