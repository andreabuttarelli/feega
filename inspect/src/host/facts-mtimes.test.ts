import { mkdtemp, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { factsOf } from './dev-server';

const OLD_SECONDS = 1_000_000;
const NEW_SECONDS = 2_000_000;

let root = '';

afterEach(() => rm(root, { recursive: true, force: true }));

describe('repository facts carry lockfile times', () => {
  it('records when each lockfile changed, and only lockfiles', async () => {
    root = await mkdtemp(join(tmpdir(), 'feega-facts-'));
    await writeFile(join(root, 'package.json'), '{}');
    await writeFile(join(root, 'package-lock.json'), '{}');
    await writeFile(join(root, 'pnpm-lock.yaml'), '');
    await utimes(join(root, 'package-lock.json'), OLD_SECONDS, OLD_SECONDS);
    await utimes(join(root, 'pnpm-lock.yaml'), NEW_SECONDS, NEW_SECONDS);

    const facts = await factsOf(root);

    expect(facts.mtimes).toEqual({ 'package-lock.json': OLD_SECONDS * 1000, 'pnpm-lock.yaml': NEW_SECONDS * 1000 });
  });
});
