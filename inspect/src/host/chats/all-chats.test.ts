import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const reads = vi.hoisted(() => ({ count: 0 }));

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>();

  return {
    ...actual,
    readFileSync: (...args: Parameters<typeof actual.readFileSync>) => {
      reads.count += 1;

      return actual.readFileSync(...args);
    }
  };
});

import { ToView } from '../../messages';
import { railRows } from '../../webview/chat-groups';
import { localChatsOf } from '../../webview/local-chats';
import { SceneRowKind } from '../../webview/scene-rows';
import { chatLedger } from '../share/chat-ledger';
import { ChatState, allChats, chatExists, type AllChatsProject } from './all-chats';

const project = (name: string, over: Partial<AllChatsProject> = {}): AllChatsProject => {
  const dir = mkdtempSync(join(tmpdir(), `feega-${name}-`));
  mkdirSync(join(dir, '.feega', 'chats'), { recursive: true });

  return { key: name, dir, name, icon: null, ...over };
};

const chat = (id: string, updatedAt: number, over: Record<string, unknown> = {}) => ({
  id,
  agent: 'claude',
  slug: null,
  title: id,
  createdAt: updatedAt,
  updatedAt,
  archived: false,
  ...over
});

const writeIndex = (one: AllChatsProject, rows: Record<string, unknown>[]) => {
  const index = Object.fromEntries(rows.map((row) => [String(row.id), row]));
  writeFileSync(join(one.dir, '.feega', 'chats', 'index.json'), JSON.stringify(index));
};

describe('all chats', () => {
  it('lists open and closed projects newest first, marking only the person archive as archived', () => {
    const open = project('shop', { state: ChatState.Working });
    const closed = project('landing');
    writeIndex(open, [chat('one', 10), chat('old', 5, { archived: true, archiveReason: 'cap' }), chat('hidden', 1, { archived: true, archiveReason: 'person' })]);
    writeIndex(closed, [chat('two', 20)]);

    const rows = allChats([open, closed]);

    expect(rows.map((row) => row.chat)).toEqual(['two', 'one', 'old', 'hidden']);
    expect(rows.map((row) => row.project)).toEqual(['landing', 'shop', 'shop', 'shop']);
    expect(rows.find((row) => row.chat === 'one')?.state).toBe(ChatState.Working);
    expect(rows.find((row) => row.chat === 'two')?.state).toBe(ChatState.Idle);
    expect(rows.find((row) => row.chat === 'old')?.archived).toBe(false);
    expect(rows.find((row) => row.chat === 'hidden')?.archived).toBe(true);
  });

  it('lists a chat only once it has something in it', () => {
    const shop = project('shop');
    writeIndex(shop, [chat('said', 10), chat('empty', 20, { title: '' })]);

    expect(allChats([shop]).map((row) => row.chat)).toEqual(['said']);
  });

  it('never lists a chat of someone else on this computer', () => {
    const shared = project('shared');
    writeIndex(shared, [chat('mine', 30, { author: 'ada' }), chat('theirs', 40, { author: 'bo' }), chat('local', 20)]);

    const rows = allChats({ projects: [shared], viewer: 'ada' });

    expect(rows.map((row) => row.chat)).toEqual(['mine', 'local']);
  });

  it('leaves another person chat out of the sidebar, the share list and the list without a shell', () => {
    const shared = project('shared');
    const rows = [chat('mine', 30, { author: 'ada' }), chat('theirs', 40, { author: 'bo' })];
    writeIndex(shared, rows);
    expect(allChats({ projects: [shared], viewer: 'ada' }).map((row) => row.chat)).toEqual(['mine']);
    const authors: Record<string, string> = { mine: 'ada', theirs: 'bo' };
    const ledger = chatLedger({ authorOf: (id) => authors[id] });
    const heard = JSON.parse(ledger.hears('ada', JSON.stringify({ kind: ToView.AiChats, chats: [{ id: 'mine' }, { id: 'theirs' }], active: null }))!) as { chats: { id: string }[] };
    expect(heard.chats.map((row) => row.id)).toEqual(['mine']);
    expect(localChatsOf(rows as never, 'shared', 'shared', 'ada').map((row) => row.chat)).toEqual(['mine']);
  });

  it('keeps at most two hundred chats', () => {
    const shared = project('many');
    writeIndex(
      shared,
      Array.from({ length: 240 }, (_, at) => chat(`c${at}`, at))
    );

    expect(allChats([shared])).toHaveLength(200);
    expect(allChats([shared])[0]?.chat).toBe('c239');
  });

  it('does not read an index again when its time and size did not change', () => {
    const shared = project('cached');
    writeIndex(shared, [chat('one', 10)]);
    allChats([shared]);
    reads.count = 0;
    allChats([shared]);

    expect(reads.count).toBe(0);
  });

  it('reads an index again when it changes', () => {
    const shared = project('changed');
    writeIndex(shared, [chat('one', 10)]);
    allChats([shared]);
    writeIndex(shared, [chat('two', 20)]);
    const path = join(shared.dir, '.feega', 'chats', 'index.json');
    utimesSync(path, new Date(), new Date(Date.now() + 1000));

    expect(allChats([shared]).map((row) => row.chat)).toEqual(['two']);
  });

  it('lets an archived chat be opened from its project', () => {
    const shared = project('open');
    writeIndex(shared, [chat('hidden', 1, { archived: true, archiveReason: 'person' })]);

    expect(chatExists(shared.dir, 'hidden')).toBe(true);
  });

  it('lets the keeper open only their own chats or the ones with no author', () => {
    const shared = project('owned');
    writeIndex(shared, [chat('mine', 30, { author: 'ada' }), chat('theirs', 40, { author: 'bo' }), chat('local', 20)]);

    expect(chatExists(shared.dir, 'mine', 'ada')).toBe(true);
    expect(chatExists(shared.dir, 'theirs', 'ada')).toBe(false);
    expect(chatExists(shared.dir, 'local', 'ada')).toBe(true);
    expect(chatExists(shared.dir, 'theirs')).toBe(false);
  });

  it('stops listing chats when the index is deleted', () => {
    const shared = project('gone');
    writeIndex(shared, [chat('one', 10)]);
    expect(allChats([shared]).map((row) => row.chat)).toEqual(['one']);
    rmSync(join(shared.dir, '.feega', 'chats', 'index.json'));
    expect(allChats([shared])).toEqual([]);
    expect(chatExists(shared.dir, 'one')).toBe(false);
  });

  it('stops listing chats when the chats folder is deleted', () => {
    const shared = project('folder-gone');
    writeIndex(shared, [chat('one', 10)]);
    expect(allChats([shared]).map((row) => row.chat)).toEqual(['one']);
    rmSync(join(shared.dir, '.feega', 'chats'), { recursive: true });
    expect(allChats([shared])).toEqual([]);
    expect(chatExists(shared.dir, 'one')).toBe(false);
  });

  it('lists one row for a chat in two projects, the newest copy', () => {
    const old = project('old');
    const fresh = project('fresh');
    writeIndex(old, [chat('same', 5, { title: 'Old' })]);
    writeIndex(fresh, [chat('same', 9, { title: 'New' })]);

    const rows = allChats([old, fresh]);

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ chat: 'same', title: 'New', project: 'fresh' });
  });

  it('leaves the chats of an app folder to that folder', () => {
    const dir = mkdtempSync(join(tmpdir(), 'feega-nested-'));
    const chats = join(dir, 'landing', '.feega', 'chats');
    mkdirSync(chats, { recursive: true });
    writeFileSync(join(chats, 'index.json'), JSON.stringify({ one: chat('one', 10) }));

    expect(allChats([{ key: 'repo', dir }, { key: 'app', dir: join(dir, 'landing') }]).map((row) => row.project)).toEqual(['app']);
  });

  it('marks the chats a project has on the scene', () => {
    const shared = project('scene', { scene: ['one'] });
    writeIndex(shared, [chat('one', 10), chat('two', 5)]);
    const rows = allChats([shared]);

    expect(rows.find((row) => row.chat === 'one')?.open).toBe(true);
    expect(rows.find((row) => row.chat === 'two')?.open).toBeUndefined();
  });

  it('marks a chat with no project as free and empties the project name', () => {
    const shop = project('shop');
    writeIndex(shop, [chat('free', 10, { free: true, cwd: '/home/me/Feega' })]);

    expect(allChats([shop])[0]).toMatchObject({ chat: 'free', free: true, projectName: '' });
  });
});

describe('a chat with nothing in it yet', () => {
  it('is listed while it is on screen with another', () => {
    const shop = project('shop', { scene: ['said', 'empty'] });
    writeIndex(shop, [chat('said', 10), chat('empty', 20, { title: '' })]);

    expect(allChats([shop]).map((row) => row.chat)).toEqual(['empty', 'said']);
  });

  it('is listed when it is alone on screen', () => {
    const shop = project('shop', { scene: ['empty'] });
    writeIndex(shop, [chat('said', 10), chat('empty', 20, { title: '' })]);
    const rows = allChats([shop]);

    expect(rows.map((row) => row.chat)).toEqual(['empty', 'said']);
    expect(rows[0]).toMatchObject({ chat: 'empty', title: '', open: true });
  });

  it('is listed inside a group', () => {
    const shop = project('shop', { scene: ['said', 'empty'] });
    writeIndex(shop, [chat('said', 10), chat('empty', 20, { title: '' })]);
    const [group] = railRows(allChats([shop]), { groups: [{ id: 'g1', name: null, chats: ['empty', 'said'] }], pins: [] }).rest;

    expect(group?.kind === SceneRowKind.Scene && group.chats.map((row) => row.chat)).toEqual(['empty', 'said']);
    expect(group?.kind === SceneRowKind.Scene && group.title).toBe('new chat, said');
  });

  it('stays hidden when it is closed without writing', () => {
    const shop = project('shop', { scene: ['said'] });
    writeIndex(shop, [chat('said', 10), chat('empty', 20, { title: '' })]);

    expect(allChats([shop]).map((row) => row.chat)).toEqual(['said']);
  });
});
