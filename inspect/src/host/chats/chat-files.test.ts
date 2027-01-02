import { existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { ItemKind } from '../ai/transcript';
import { lookForChat } from '../../../../packages/faces/src';
import { ArchiveReason, chatAuthorReader, chatFilesOf, isPersonArchived } from './chat-files';

const meta = { id: 'one', agent: 'opencode', slug: null, title: 'Blue button', createdAt: 1, updatedAt: 1 };
const items = [{ kind: ItemKind.Note as const, text: 'make it blue' }];

it('names a transcript by its full path, so an agent in any worktree can read it', async () => {
  const project = mkdtempSync(join(tmpdir(), 'chats-project-'));
  const files = chatFilesOf(() => project);

  await files.shelve([meta], { one: items });
  const path = files.pathOf('one');
  const [hit] = await files.search('blue', 5);

  expect(await files.read('one')).toEqual(items);
  expect(path).toBe(join(project, '.feega/chats/one.jsonl'));
  expect(hit.file).toBe(path);
});

it('still reads, renames and archives a chat saved in an app folder without touching it', async () => {
  const project = mkdtempSync(join(tmpdir(), 'chats-legacy-'));
  const app = join(project, 'landing');
  const legacy = chatFilesOf(() => app);
  const legacyIndex = join(app, '.feega/chats/index.json');
  const legacyTranscript = join(app, '.feega/chats/one.jsonl');
  await legacy.save({ ...meta, title: 'Blue button' }, items);
  const before = [readFileSync(legacyIndex, 'utf8'), readFileSync(legacyTranscript, 'utf8')];
  const files = chatFilesOf(() => project, undefined, () => app);

  expect(Object.keys(await files.index())).toEqual(['one']);
  expect(await files.read('one')).toEqual(items);
  expect(await files.search('blue', 5)).toEqual([expect.objectContaining({ id: 'one', archived: false, file: legacyTranscript })]);

  await files.archive({ ...meta, title: 'Blue button' }, true);
  expect((await files.index()).one).toMatchObject({ archived: true, archiveReason: ArchiveReason.Person });
  expect(await files.read('one')).toEqual(items);
  expect(await files.search('blue', 5)).toEqual([expect.objectContaining({ id: 'one', archived: true })]);

  await files.save({ ...meta, title: 'Renamed' }, items);
  expect((await files.index()).one).toMatchObject({ title: 'Renamed' });
  expect(await files.read('one')).toEqual(items);
  expect(files.pathOf('one')).toBe(join(project, '.feega/chats/one.jsonl'));
  expect([readFileSync(legacyIndex, 'utf8'), readFileSync(legacyTranscript, 'utf8')]).toEqual(before);
});

it('keeps the author of a chat in the index', async () => {
  const project = mkdtempSync(join(tmpdir(), 'chats-author-'));
  const files = chatFilesOf(() => project);

  await files.save({ ...meta, author: 'ada' }, items);
  const index = JSON.parse(readFileSync(join(project, '.feega/chats/index.json'), 'utf8')) as Record<string, { author?: string }>;

  expect(index.one.author).toBe('ada');
});

it('reads the author of a chat from the index again after a restart', async () => {
  const project = mkdtempSync(join(tmpdir(), 'chats-restart-'));
  const files = chatFilesOf(() => project);

  await files.save({ ...meta, author: 'ada' }, items);
  expect(chatAuthorReader(() => project)('one')).toBe('ada');
  expect(chatAuthorReader(() => project)('two')).toBeUndefined();
});

it('searches only the chats of the calling chat author, and none when the caller is unknown on a kept machine', async () => {
  const project = mkdtempSync(join(tmpdir(), 'chats-search-'));
  const files = chatFilesOf(() => project, 'ada');

  await files.save({ ...meta, id: 'ada-chat', author: 'ada', title: 'Ada' }, [{ kind: ItemKind.Note as const, text: 'blue secret' }]);
  await files.save({ ...meta, id: 'bo-chat', author: 'bo', title: 'Bo' }, [{ kind: ItemKind.Note as const, text: 'blue plan' }]);

  expect((await files.search('blue', 10, 'ada-chat')).map((hit) => hit.id)).toEqual(['ada-chat']);
  expect((await files.search('blue', 10, 'bo-chat')).map((hit) => hit.id)).toEqual(['bo-chat']);
  expect(await files.search('blue', 10)).toEqual([]);
  expect((await chatFilesOf(() => project).search('blue', 10)).map((hit) => hit.id).sort()).toEqual(['ada-chat', 'bo-chat']);
});

it('knows the author of a chat when the app lives in a folder of the project', async () => {
  const project = mkdtempSync(join(tmpdir(), 'chats-monorepo-'));

  await chatFilesOf(() => join(project, 'apps/web')).save({ ...meta, id: 'in-sub-app', author: 'bo' }, items);

  expect(chatAuthorReader(() => project)('in-sub-app')).toBe('bo');
});

it('keeps the person archive apart from the live cap and brings a chat back', async () => {
  const project = mkdtempSync(join(tmpdir(), 'chats-archive-'));
  const files = chatFilesOf(() => project);

  await files.save(meta, items);
  await files.archive(meta, true);
  const archived = (await files.index()).one;
  await files.archive(meta, false);

  expect(archived).toMatchObject({ archived: true, archiveReason: ArchiveReason.Person });
  expect(isPersonArchived(archived)).toBe(true);
  expect((await files.index()).one).toMatchObject({ archived: false });
  expect(isPersonArchived((await files.index()).one)).toBe(false);
});

it('marks chats past the live cap with their own reason so they stay live', async () => {
  const project = mkdtempSync(join(tmpdir(), 'chats-cap-'));
  const files = chatFilesOf(() => project);

  await files.shelve([meta], { one: items });
  const row = (await files.index()).one;

  expect(row).toMatchObject({ archived: true, archiveReason: ArchiveReason.Cap });
  expect(isPersonArchived(row)).toBe(false);
});

it('keeps the person archive across later saves', async () => {
  const project = mkdtempSync(join(tmpdir(), 'chats-keep-archive-'));
  const files = chatFilesOf(() => project);

  await files.save(meta, items);
  await files.archive(meta, true);
  await files.save({ ...meta, title: 'Renamed' }, items);

  expect((await files.index()).one).toMatchObject({ title: 'Renamed', archived: true, archiveReason: ArchiveReason.Person });
});

it('stores a face for every chat of the index at the first save, and keeps the stored ones', async () => {
  const project = mkdtempSync(join(tmpdir(), 'chats-faces-'));
  const path = join(project, '.feega/chats/index.json');
  const own = { shape: 'drop', color: '#0f9d58', face: 'grin' };
  mkdirSync(join(project, '.feega/chats'), { recursive: true });
  writeFileSync(path, JSON.stringify({ asleep: { ...meta, id: 'asleep', archived: false }, chosen: { ...meta, id: 'chosen', archived: false, face: own } }));

  await chatFilesOf(() => project).save(meta, items);
  const index = JSON.parse(readFileSync(path, 'utf8')) as Record<string, { face?: unknown }>;

  expect(index.asleep.face).toEqual(lookForChat('asleep'));
  expect(index.one.face).toEqual(lookForChat('one'));
  expect(index.chosen.face).toEqual(own);
});

it('keeps the chats out of git from the first write, a chat with no message too', async () => {
  const project = mkdtempSync(join(tmpdir(), 'chats-git-'));

  await chatFilesOf(() => project).save(meta, []);

  expect(readFileSync(join(project, '.feega/chats/.gitignore'), 'utf8')).toBe('*\n');
});

it('stores the missing faces when a project opens, and writes nothing once they are there', async () => {
  const project = mkdtempSync(join(tmpdir(), 'chats-open-faces-'));
  const path = join(project, '.feega/chats/index.json');
  const files = chatFilesOf(() => project);
  await files.adopt([], {});

  expect(existsSync(path)).toBe(false);

  mkdirSync(join(project, '.feega/chats'), { recursive: true });
  writeFileSync(path, JSON.stringify({ asleep: { id: 'asleep', agent: 'claude', slug: null, title: 'Asleep', createdAt: 1, updatedAt: 1, archived: false } }));
  await files.adopt([], {});
  const stored = readFileSync(path, 'utf8');

  expect(JSON.parse(stored).asleep.face).toEqual(lookForChat('asleep'));

  const written = statSync(path).ino;
  await files.adopt([], {});

  expect(statSync(path).ino).toBe(written);
});
