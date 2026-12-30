import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { turnsImported, turnWatch } from './turn-changes';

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
  expect(watch.changed().map((file) => file.path)).toEqual(['.feega/boards/gift/frame.svelte']);
  await rm(root, { recursive: true });
});

it('counts nothing as touched while the baseline is still being read', async () => {
  const root = await mkdtemp(join(tmpdir(), 'feega-turn-'));
  await writeFile(join(root, 'a.css'), 'a0');
  const watch = turnWatch(root);
  const starting = watch.begin();
  const early = await watch.touched();
  await starting;

  expect(early).toBe(false);
  expect(await watch.touched()).toBe(false);
  await rm(root, { recursive: true });
});

it('does not count a person change in Feego or a proposal as the agent writing', async () => {
  const root = await mkdtemp(join(tmpdir(), 'feega-turn-'));
  await writeFile(join(root, 'a.css'), 'a0');
  const watch = turnWatch(root);
  await watch.begin();
  await writeFile(join(root, 'a.css'), 'a2');
  turnsImported(root, [{ path: 'a.css', before: 'a0', after: 'a2' }]);

  expect(await watch.touched()).toBe(false);

  await mkdir(join(root, '.feega/variants/v/files'), { recursive: true });
  await writeFile(join(root, '.feega/variants/v/files/a.css'), 'proposal');
  expect(await watch.touched()).toBe(false);
  await rm(root, { recursive: true });
});
