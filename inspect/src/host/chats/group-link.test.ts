import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { groupLink } from './group-link';

it('carries the name and face of a chat of a closed project without writing its index', async () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'group-link-')));
  mkdirSync(join(root, '.feega/chats'), { recursive: true });
  writeFileSync(join(root, '.feega/chats/index.json'), JSON.stringify({ c1: { id: 'c1', agent: 'claude', slug: null, title: 'Header', createdAt: 1, updatedAt: 2 } }));
  const link = groupLink({ settings: () => JSON.stringify({ recents: [{ dir: root, at: 1 }] }), editors: () => [] });
  const member = await link.find('c1');
  const index = JSON.parse(readFileSync(join(root, '.feega/chats/index.json'), 'utf8')) as Record<string, { name?: string; face?: unknown }>;

  expect(member).toMatchObject({ name: expect.any(String), face: expect.objectContaining({ shape: expect.any(String) }) });
  expect(index.c1?.name).toBeUndefined();
  expect(index.c1?.face).toBeUndefined();
});

it('keeps the title of a renamed chat as its name', async () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'group-link-')));
  mkdirSync(join(root, '.feega/chats'), { recursive: true });
  writeFileSync(join(root, '.feega/chats/index.json'), JSON.stringify({ c1: { id: 'c1', agent: 'claude', slug: null, title: 'Header work', createdAt: 1, updatedAt: 2, named: true } }));
  const link = groupLink({ settings: () => JSON.stringify({ recents: [{ dir: root, at: 1 }] }), editors: () => [] });
  const member = await link.find('c1');

  expect(member).toMatchObject({ name: 'Header work' });
});
