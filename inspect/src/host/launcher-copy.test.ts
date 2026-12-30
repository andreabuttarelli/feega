import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { copyLauncher } from './launcher-copy';

const made: string[] = [];

afterEach(() => Promise.all(made.splice(0).map((dir) => rm(dir, { recursive: true, force: true }))));

it('marks the copied launcher as modules, so Node before 20.19 can start it', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'launcher-copy-'));
  made.push(dir);
  const source = join(dir, 'source');
  const target = join(dir, 'node_modules', '.feega-inspect');
  await mkdir(source);
  await writeFile(join(source, 'vite.js'), 'export const feegaSource = 1;\n');

  await copyLauncher(source, target);

  expect(JSON.parse(await readFile(join(target, 'package.json'), 'utf8'))).toEqual({ type: 'module' });
});
