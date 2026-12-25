import { mkdtemp, rm, writeFile } from 'node:fs/promises';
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
