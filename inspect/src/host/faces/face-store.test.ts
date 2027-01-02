import { existsSync } from 'node:fs';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { rm } from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_FEEGO } from '../../../../packages/faces/src';
import { isOnMachine, FEEGA_PLACES } from '../../../../packages/carry-on/src/project-paths';
import { FACE_FILE, faceStore } from './face-store';

describe('the face file of a project', () => {
  let root = '';

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'face-'));
  });

  afterEach(() => rm(root, { recursive: true, force: true }));

  it('gives a new project a face of its own without writing in the project', async () => {
    const born = await faceStore(() => root).load();

    expect(await faceStore(() => root).load()).toEqual(born);
    expect(existsSync(join(root, '.feega'))).toBe(false);
  });

  it('answers the default when the file is broken, and saves what is chosen', async () => {
    const store = faceStore(() => root);
    await store.save({ shape: 'dome', color: '#ff5100', face: 'happy' });
    expect(await store.load()).toEqual({ shape: 'dome', color: '#ff5100', face: 'happy' });

    await writeFile(join(root, FACE_FILE), '{oops');
    expect(await store.load()).toEqual(DEFAULT_FEEGO);
  });

  it('travels with the project', () => {
    expect(FEEGA_PLACES['face.json']?.place).toBe('saved');
    expect(isOnMachine(FACE_FILE)).toBe(false);
  });
});
