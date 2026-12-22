import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { writeAtomic } from './atomic-write';
import { isSettings } from './settings-path';

let dir = '';

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('isSettings', () => {
  it.each([
    ['.feega/swarm.json', true],
    ['.feega/agents/designer.md', true],
    ['.feega', true],
    ['./.feega/flows/a.json', true],
    ['src/.feega/x', false],
    ['.feegaish/x', false],
    ['src/app.css', false]
  ])('%s -> %s', (path, expected) => {
    expect(isSettings(path)).toBe(expected);
  });
});

describe('writeAtomic', () => {
  it('writes the file and leaves no temp file behind', async () => {
    dir = await mkdtemp(join(tmpdir(), 'feega-atomic-'));

    await writeAtomic(join(dir, 'deep', 'swarm.json'), '{"a":1}');

    expect(await readFile(join(dir, 'deep', 'swarm.json'), 'utf8')).toBe('{"a":1}');
    expect(await readdir(join(dir, 'deep'))).toEqual(['swarm.json']);
  });

  it('keeps the old content when the new write cannot be renamed into place', async () => {
    dir = await mkdtemp(join(tmpdir(), 'feega-atomic-'));
    await writeFile(join(dir, 'taken'), 'old');

    await expect(writeAtomic(join(dir, 'taken', 'child'), 'new')).rejects.toThrow();

    expect(await readFile(join(dir, 'taken'), 'utf8')).toBe('old');
  });
});
