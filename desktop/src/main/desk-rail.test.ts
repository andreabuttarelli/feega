import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { deskState } from './desk';
import { railDesk } from './desk-rail';
import { settingsStore } from './store';

const fresh = () => mkdtempSync(join(tmpdir(), 'feega-rail-'));

describe('the desk chat rail', () => {
  it('saves an act and broadcasts it to every open project', () => {
    const store = settingsStore(fresh());
    const broadcasts: unknown[] = [];
    const rail = railDesk(store, () => broadcasts.push(deskState({ tabs: [], recents: [], active: null, home: [], email: null, fullScreen: false, update: { state: 'idle' } } as never, new Map(), 'darwin', [], true, undefined, undefined, [], railDesk(store, () => undefined).rail())));

    expect(rail.act(JSON.stringify({ op: 'pin', id: 'one' }))).toBe(true);
    expect(store.get().chatRail?.pins).toEqual(['one']);
    expect(broadcasts).toHaveLength(1);
    expect((broadcasts[0] as { chatRail: { pins: string[] } }).chatRail.pins).toEqual(['one']);
  });

  it('rejects a malformed act without saving or broadcasting', () => {
    const store = settingsStore(fresh());
    let calls = 0;
    const rail = railDesk(store, () => (calls += 1));

    expect(rail.act('{"op":"rename"}')).toBe(false);
    expect(rail.act('not json')).toBe(false);
    expect(store.get().chatRail).toBeNull();
    expect(calls).toBe(0);
  });

  it('seeds one group once from a scene with two chats', () => {
    const store = settingsStore(fresh());
    const rail = railDesk(store, () => undefined);

    expect(rail.seed(['one', 'two'])).toBe(true);
    expect(store.get().chatRail?.groups).toHaveLength(1);
    expect(store.get().chatRail?.groups[0]?.chats).toEqual(['one', 'two']);
    expect(rail.seed(['three', 'four'])).toBe(false);
    expect(store.get().chatRail?.groups).toHaveLength(1);
  });

  it('adds a chat newly put beside others to their saved group', () => {
    const store = settingsStore(fresh());
    const rail = railDesk(store, () => undefined);

    rail.meet(['one'], ['one', 'two']);
    rail.meet(['one', 'two'], ['one', 'two', 'three']);

    expect(store.get().chatRail?.groups.map((group) => group.chats)).toEqual([['one', 'two', 'three']]);
  });

  const savedAs = (...groups: string[][]) => {
    const store = settingsStore(fresh());
    store.setChatRail({ groups: groups.map((chats, at) => ({ id: `g${at + 1}`, name: null, chats })), pins: [] });
    const groupsNow = () => store.get().chatRail?.groups.map((group) => group.chats);

    return { rail: railDesk(store, () => undefined), groupsNow };
  };

  it('moves a chat to the group of the chat it is put beside', () => {
    const { rail, groupsNow } = savedAs(['a', 'b'], ['c', 'd']);

    rail.meet(['c'], ['a', 'c']);

    expect(groupsNow()).toEqual([['c', 'd', 'a']]);
  });

  it('adds a chat that takes the place of another without dropping it', () => {
    const { rail, groupsNow } = savedAs(['a', 'b']);

    rail.meet(['a', 'b'], ['a', 'c']);

    expect(groupsNow()).toEqual([['a', 'b', 'c']]);
  });

  it('keeps the group whole when a chat is closed from the screen', () => {
    const { rail, groupsNow } = savedAs(['a', 'b', 'c']);

    rail.meet(['a', 'b', 'c'], ['a', 'c']);
    rail.meet(['a', 'c'], ['a']);

    expect(groupsNow()).toEqual([['a', 'b', 'c']]);
  });

  it('keeps a group when the whole screen changes at once', () => {
    const { rail, groupsNow } = savedAs(['a', 'b']);

    rail.meet(['a', 'b'], ['x']);

    expect(groupsNow()).toEqual([['a', 'b']]);
  });

  it('leaves out a chat taken out of the group while it stays on screen', () => {
    const { rail, groupsNow } = savedAs(['a', 'b', 'c']);
    rail.act(JSON.stringify({ op: 'take-out', chat: 'b' }));

    expect(rail.meet(['a', 'b', 'c'], ['a', 'b', 'c'])).toBe(false);
    expect(groupsNow()).toEqual([['a', 'c']]);
  });

  it('leaves out a chat taken out of the group after a restart', () => {
    const { rail, groupsNow } = savedAs(['a', 'b', 'c']);
    rail.act(JSON.stringify({ op: 'take-out', chat: 'b' }));
    rail.meet(undefined, ['a', 'b', 'c']);

    expect(groupsNow()).toEqual([['a', 'c']]);
  });

  it('forgets only chats deleted explicitly', () => {
    const store = settingsStore(fresh());
    const rail = railDesk(store, () => undefined);
    store.setChatRail({ groups: [{ id: 'g1', name: null, chats: ['a', 'b'] }], pins: ['g1'] });

    expect(rail.seed(['x', 'y'])).toBe(false);
    expect(store.get().chatRail?.groups).toEqual([{ id: 'g1', name: null, chats: ['a', 'b'] }]);
    expect(rail.forget(['a'])).toBe(true);
    expect(store.get().chatRail).toEqual({ groups: [], pins: ['b'] });
  });
});
