import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { ChatState, ProjectKind, type DeskSummary } from '../../../inspect/src/webview/project-menu';
import { deskChats, deskState } from './desk';

const project = () => {
  const dir = mkdtempSync(join(tmpdir(), 'feega-desk-chats-'));
  mkdirSync(join(dir, '.feega', 'chats'), { recursive: true });

  return dir;
};

const index = (dir: string, ids: string[]) => {
  const rows = Object.fromEntries(ids.map((id, at) => [id, { id, agent: 'claude', slug: null, title: id, createdAt: at, updatedAt: at }]));
  writeFileSync(join(dir, '.feega', 'chats', 'index.json'), JSON.stringify(rows));
};

describe('desk chats', () => {
  it('marks the chats a project has on the scene from its summary', () => {
    const dir = project();
    index(dir, ['one', 'two']);
    const state = { tabs: [{ id: 'tab-1', dir, name: 'shop' }], recents: [] } as never;
    const summaries: Map<string, DeskSummary> = new Map([['tab-1', { working: false, waiting: 0, chats: ['one'] }]]);
    const rows = deskChats(state, summaries);

    expect(rows.find((row) => row.chat === 'one')?.open).toBe(true);
    expect(rows.find((row) => row.chat === 'two')?.open).toBeUndefined();
    expect(rows[0]?.state).toBe(ChatState.Idle);
  });

  it('gives each chat its own state from the ids the summary carries', () => {
    const dir = project();
    index(dir, ['one', 'two', 'three']);
    const state = { tabs: [{ id: 'tab-1', dir, name: 'shop' }], recents: [] } as never;
    const summaries: Map<string, DeskSummary> = new Map([['tab-1', { working: true, waiting: 1, workingChats: ['one'], waitingChats: ['two'] }]]);
    const rows = deskChats(state, summaries);

    expect(rows.find((row) => row.chat === 'one')?.state).toBe(ChatState.Working);
    expect(rows.find((row) => row.chat === 'two')?.state).toBe(ChatState.Waiting);
    expect(rows.find((row) => row.chat === 'three')?.state).toBe(ChatState.Idle);
  });

  it('lists an open empty chat that is not saved yet, and not once it is closed', () => {
    const dir = project();
    index(dir, ['one']);
    const state = { tabs: [{ id: 'tab-1', dir, name: 'shop' }], recents: [] } as never;
    const empty = { id: 'new', agent: 'claude' as never, slug: null, title: '', updatedAt: 9 };
    const open: Map<string, DeskSummary> = new Map([['tab-1', { working: false, waiting: 0, chats: ['new'], unsaved: [empty] }]]);
    const closed: Map<string, DeskSummary> = new Map([['tab-1', { working: false, waiting: 0, chats: [], unsaved: [empty] }]]);

    expect(deskChats(state, open).map((row) => row.chat)).toEqual(['new', 'one']);
    expect(deskChats(state, closed).map((row) => row.chat)).toEqual(['one']);
  });

  it('carries the project filter and named selections in the desk state', () => {
    const dir = project();
    const state = { tabs: [{ id: 'tab-1', dir, name: 'shop', status: 'ready', views: [], view: 'home' }], recents: [{ dir: '/work/blog', name: 'blog', at: 4 }], active: 'tab-1', home: [], email: null, fullScreen: false, update: { state: 'idle' } } as never;
    const filter = { keys: ['tab-1'], folders: [dir], name: 'work' };
    const selections = [{ name: 'work', folders: [dir] }];
    const desk = deskState(state, new Map(), 'darwin', [], true, 360, filter, selections);

    expect(desk.filter).toEqual(filter);
    expect(desk.railWidth).toBe(360);
    expect(desk.selections).toEqual(selections);
    expect(desk.projects.find((one) => one.kind === ProjectKind.Recent)?.folder).toBe('/work/blog');
  });

  it('carries the chat rail in the desk state', () => {
    const state = { tabs: [], recents: [], active: null, home: [], email: null, fullScreen: false, update: { state: 'idle' } } as never;
    const chatRail = { groups: [{ id: 'g1', name: 'work', chats: ['one', 'two'] }], pins: ['g1'] };
    const desk = deskState(state, new Map(), 'darwin', [], true, undefined, undefined, [], chatRail);

    expect(desk.chatRail).toEqual(chatRail);
  });

  it('lists the chats started by the home process in the free folder', () => {
    const home = mkdtempSync(join(tmpdir(), 'feega-desk-home-'));
    const free = join(home, 'Feega');
    mkdirSync(join(free, '.feega', 'chats'), { recursive: true });
    writeFileSync(join(free, '.feega', 'chats', 'index.json'), JSON.stringify({ h1: { id: 'h1', agent: 'claude', slug: null, title: 'Home', createdAt: 1, updatedAt: 2, free: true, cwd: free } }));
    vi.stubEnv('HOME', home);
    const rows = deskChats({ tabs: [], recents: [] } as never, new Map());
    vi.unstubAllEnvs();

    expect(rows).toMatchObject([{ chat: 'h1', title: 'Home', free: true, projectName: '' }]);
  });
});
