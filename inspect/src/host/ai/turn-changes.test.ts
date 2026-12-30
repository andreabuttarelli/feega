import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { turnWatch } from './turn-changes';

const MANY = 80;

it('remembers what every file held before the turn', async () => {
  const root = await mkdtemp(join(tmpdir(), 'feega-turn-'));
  await Promise.all(Array.from({ length: MANY }, (_, i) => writeFile(join(root, `f${i}.txt`), `before ${i}`)));
  const watch = turnWatch(root);
  await watch.begin();
  await Promise.all(Array.from({ length: MANY }, (_, i) => writeFile(join(root, `f${i}.txt`), `after, ${i}`)));

  const changes = await watch.settle();

  expect(changes).toHaveLength(MANY);
  expect(changes.every((change) => change.before.startsWith('before ') && change.after.startsWith('after, '))).toBe(true);
  await rm(root, { recursive: true });
});

it('records an edit to a board frame that was already there', async () => {
  const root = await mkdtemp(join(tmpdir(), 'feega-turn-'));
  const board = join(root, '.feega/boards/gift');
  await mkdir(board, { recursive: true });
  await writeFile(join(root, '.gitignore'), '.feega\n');
  await writeFile(join(board, 'frame.svelte'), '<p>before</p>\n');
  await writeFile(join(board, 'note.txt'), 'mine');
  const watch = turnWatch(root);
  await watch.begin();
  await writeFile(join(board, 'frame.svelte'), '<p>after it</p>\n');
  await writeFile(join(board, 'note.txt'), 'mine, changed');

  const changes = await watch.settle();

  expect(changes).toEqual([{ path: '.feega/boards/gift/frame.svelte', before: '<p>before</p>\n', after: '<p>after it</p>\n' }]);
  expect((await watch.changed()).map((file) => file.path)).toEqual(['.feega/boards/gift/frame.svelte']);
  await rm(root, { recursive: true });
});
