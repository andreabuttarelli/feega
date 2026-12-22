import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ToolStatus } from '../ai/agent-session';
import { ItemKind, type Item } from '../ai/transcript';
import type { ChatMeta } from '../ai/ai-chat';
import { chatFiles, chatFilesOf } from './chat-files';

const root = () => mkdtempSync(join(tmpdir(), 'chat-files-'));

const meta = (id: string, over: Partial<ChatMeta> = {}): ChatMeta => ({ id, agent: 'claude', slug: 'designer', title: `chat ${id}`, createdAt: 1, updatedAt: 2, ...over });

const items: Item[] = [
  { kind: ItemKind.User, text: 'make the hero bigger', context: null },
  { kind: ItemKind.Tool, tool: { id: 't', title: 'Edit src/hero.css', kind: 'edit', status: ToolStatus.Done, diffs: [] } },
  { kind: ItemKind.Agent, text: 'Done, the hero is 20 percent bigger.' }
];

describe('the raw transcript', () => {
  it('is one json item per line, in .feega/chats, and reads back whole', async () => {
    const dir = root();
    const files = chatFiles(dir);

    await files.save(meta('c1'), items);

    expect(readFileSync(join(dir, '.feega/chats/c1.jsonl'), 'utf8').trim().split('\n')).toHaveLength(3);
    expect(await files.read('c1')).toEqual(items);
    expect(files.pathOf('c1')).toBe('.feega/chats/c1.jsonl');
  });

  it('is kept out of git', async () => {
    const dir = root();

    await chatFiles(dir).save(meta('c1'), items);

    expect(readFileSync(join(dir, '.feega/chats/.gitignore'), 'utf8')).toBe('*\n');
  });

  it('is replaced by the longer transcript of the same chat', async () => {
    const files = chatFiles(root());
    await files.save(meta('c1'), items.slice(0, 1));

    await files.save(meta('c1'), items);

    expect(await files.read('c1')).toHaveLength(3);
  });

  it('refuses an id that would leave the folder', async () => {
    const dir = root();

    await expect(chatFiles(dir).save(meta('../escape'), items)).rejects.toThrow();
    expect(existsSync(join(dir, '.feega/escape.jsonl'))).toBe(false);
  });

  it('is empty for a chat that was never saved', async () => {
    expect(await chatFiles(root()).read('nope')).toEqual([]);
  });
});

describe('the archive', () => {
  it('marks a chat as archived and deletes nothing', async () => {
    const dir = root();
    const files = chatFiles(dir);
    await files.save(meta('old'), items);

    await files.shelve([meta('old')]);

    expect(await files.read('old')).toEqual(items);
    expect((await files.index())['old']).toMatchObject({ title: 'chat old', archived: true });
  });

  it('archives a chat whose transcript was not saved yet, by saving it first', async () => {
    const files = chatFiles(root());

    await files.shelve([meta('old')], { old: items });

    expect(await files.read('old')).toEqual(items);
  });

  it('keeps the archived mark when the chat is saved again', async () => {
    const files = chatFiles(root());
    await files.save(meta('old'), items);
    await files.shelve([meta('old')]);

    await files.save(meta('old', { title: 'renamed' }), items);

    expect((await files.index())['old']).toMatchObject({ title: 'renamed', archived: true });
  });

  it('keeps chats that were saved at the same time', async () => {
    const files = chatFiles(root());

    await Promise.all([files.save(meta('a'), items), files.save(meta('b'), items), files.shelve([meta('c')], { c: items })]);

    expect(Object.keys(await files.index()).sort()).toEqual(['a', 'b', 'c']);
  });
});

describe('searching past chats', () => {
  it('finds a word in a live chat and in an archived one, newest first', async () => {
    const files = chatFiles(root());
    await files.save(meta('live', { updatedAt: 20 }), items);
    await files.save(meta('old', { updatedAt: 10 }), [{ kind: ItemKind.User, text: 'the HERO needs a shadow', context: null }]);
    await files.shelve([meta('old', { updatedAt: 10 })]);

    const found = await files.search('hero', 10);

    expect(found.map((hit) => [hit.id, hit.archived])).toEqual([['live', false], ['old', true]]);
    expect(found[0]).toMatchObject({ title: 'chat live', file: '.feega/chats/live.jsonl', line: 1 });
    expect(found[0].snippet).toContain('hero');
  });

  it('finds a file name in a tool call', async () => {
    const files = chatFiles(root());
    await files.save(meta('c1'), items);

    expect((await files.search('src/hero.css', 10)).map((hit) => hit.line)).toEqual([2]);
  });

  it('gives the first match of each chat and stops at the limit', async () => {
    const files = chatFiles(root());
    await Promise.all(['a', 'b', 'c'].map((id) => files.save(meta(id), [...items, ...items])));

    const found = await files.search('hero', 2);

    expect(found).toHaveLength(2);
    expect(found.map((hit) => hit.line)).toEqual([1, 1]);
  });

  it('finds nothing for an empty question', async () => {
    const files = chatFiles(root());
    await files.save(meta('c1'), items);

    expect(await files.search('  ', 10)).toEqual([]);
  });
});

describe('chatFilesOf', () => {
  it('follows the project the editor has open', async () => {
    const [first, second] = [root(), root()];
    let open = first;
    const files = chatFilesOf(() => open);

    await files.save(meta('a'), items);
    open = second;
    await files.save(meta('b'), items);

    expect(Object.keys(await chatFiles(first).index())).toEqual(['a']);
    expect(Object.keys(await chatFiles(second).index())).toEqual(['b']);
  });
});
