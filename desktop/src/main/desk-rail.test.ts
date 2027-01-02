import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { stateDirFor } from '../../../inspect/src/host/state-dir';
import { openBeside, EMPTY_PANELS } from '../../../inspect/src/webview/chat-panels';
import { EMPTY_WORK } from '../../../inspect/src/webview/home/work-memory';
import { deskState } from './desk';
import { railDesk, seedRail } from './desk-rail';
import { settingsStore } from './store';

const fresh = () => mkdtempSync(join(tmpdir(), 'feega-rail-'));

const leftOpen = (root: string, env: NodeJS.ProcessEnv, chat: string, beside: string[]) => {
  const panels = beside.reduce((layout, one) => openBeside(layout, one), EMPTY_PANELS);
  mkdirSync(stateDirFor(root, env), { recursive: true });
  writeFileSync(join(stateDirFor(root, env), 'state.json'), JSON.stringify({ 'feegaInspect.work': { ...EMPTY_WORK, chat, panels } }));
};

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

  it('has the groups of every project left open before any chat is clicked', () => {
    const data = fresh();
    const env = { XDG_CACHE_HOME: join(data, 'editor-data') };
    leftOpen('/shop', env, 'one', ['two', 'three']);
    leftOpen('/blog', env, 'four', ['five']);
    leftOpen('/docs', env, 'alone', []);
    const store = settingsStore(data);
    ['/shop', '/blog', '/docs', '/never-opened'].forEach((dir) => store.visit(dir));

    seedRail(store, env);

    const groups = settingsStore(data).get().chatRail?.groups.map((group) => group.chats);
    expect(groups).toHaveLength(2);
    expect(groups).toEqual(expect.arrayContaining([['one', 'two', 'three'], ['four', 'five']]));
  });

  it('keeps the saved groups whatever was left open', () => {
    const data = fresh();
    const env = { XDG_CACHE_HOME: join(data, 'editor-data') };
    const store = settingsStore(data);
    store.visit('/shop');
    seedRail(store, env);
    leftOpen('/shop', env, 'one', ['two']);

    seedRail(store, env);

    expect(store.get().chatRail).toEqual({ groups: [], pins: [] });
  });

  it('forgets only chats deleted explicitly', () => {
    const store = settingsStore(fresh());
    const rail = railDesk(store, () => undefined);
    store.setChatRail({ groups: [{ id: 'g1', name: null, chats: ['a', 'b'] }], pins: ['g1'] });

    expect(rail.forget(['a'])).toBe(true);
    expect(store.get().chatRail).toEqual({ groups: [], pins: ['b'] });
  });

  it('loads an old settings file without a synced rail and stamps later changes', () => {
    const data = fresh();
    writeFileSync(join(data, 'settings.json'), JSON.stringify({ chatRail: { groups: [{ id: 'g1', name: null, chats: ['a', 'b'] }], pins: ['g1'] } }));
    const store = settingsStore(data);

    expect(store.get().chatRail).toEqual({ groups: [{ id: 'g1', name: null, chats: ['a', 'b'] }], pins: ['g1'] });
    expect(store.get().syncedRail?.groups[0]?.id).toBe('g1');

    const rail = railDesk(store, () => undefined);
    expect(rail.act(JSON.stringify({ op: 'pin', id: 'c' }))).toBe(true);
    expect(store.get().chatRail?.pins).toEqual(['g1', 'c']);
    expect(JSON.parse(readFileSync(join(data, 'settings.json'), 'utf8')).syncedRail.pins.map((pin: { id: string }) => pin.id)).toEqual(['g1', 'c']);
  });
});
