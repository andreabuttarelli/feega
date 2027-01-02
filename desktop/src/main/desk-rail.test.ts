import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DeskAct } from '../../../inspect/src/webview/project-menu';
import { deskState } from './desk';
import { railDesk } from './desk-rail';
import { settingsStore } from './store';

const fresh = () => mkdtempSync(join(tmpdir(), 'feega-rail-'));

describe('the desk chat rail', () => {
  it('saves an act and broadcasts it to every open project', () => {
    const store = settingsStore(fresh());
    const broadcasts: unknown[] = [];
    const rail = railDesk(store, () => broadcasts.push(deskState({ tabs: [], recents: [], active: null, home: [], email: null, fullScreen: false, update: { state: 'idle' } } as never, new Map(), 'darwin', [], true, undefined, [], railDesk(store, () => undefined).rail())));

    expect(rail.act(DeskAct.ChatRail, JSON.stringify({ op: 'pin', id: 'one' }))).toBe(true);
    expect(store.get().chatRail?.pins).toEqual(['one']);
    expect(broadcasts).toHaveLength(1);
    expect((broadcasts[0] as { chatRail: { pins: string[] } }).chatRail.pins).toEqual(['one']);
  });

  it('rejects a malformed act without saving or broadcasting', () => {
    const store = settingsStore(fresh());
    let calls = 0;
    const rail = railDesk(store, () => (calls += 1));

    expect(rail.act(DeskAct.ChatRail, '{"op":"rename"}')).toBe(false);
    expect(rail.act(DeskAct.ChatRail, 'not json')).toBe(false);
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
