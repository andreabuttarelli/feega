import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { ItemKind } from '../ai/transcript';
import { chatFilesOf } from './chat-files';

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
