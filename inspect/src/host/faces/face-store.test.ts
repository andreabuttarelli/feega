import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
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

  it('answers the default when there is no file or it is broken', async () => {
    const store = faceStore(() => root);
    expect(await store.load()).toEqual(DEFAULT_FEEGO);

    await store.save({ shape: 'dome', color: '#ff5100', face: 'happy' });
    await writeFile(join(root, FACE_FILE), '{oops');
    expect(await store.load()).toEqual(DEFAULT_FEEGO);
  });

  it('saves the look and removes the file on reset', async () => {
    const store = faceStore(() => root);
    await store.save({ shape: 'dome', color: '#ff5100', face: 'happy' });
    expect(JSON.parse(await readFile(join(root, FACE_FILE), 'utf8'))).toEqual({ shape: 'dome', color: '#ff5100', face: 'happy' });
    expect(await store.load()).toEqual({ shape: 'dome', color: '#ff5100', face: 'happy' });

    await store.save(DEFAULT_FEEGO);
    await expect(readFile(join(root, FACE_FILE), 'utf8')).rejects.toThrow();
  });

  it('travels with the project', () => {
    expect(FEEGA_PLACES['face.json']?.place).toBe('saved');
    expect(isOnMachine(FACE_FILE)).toBe(false);
  });
});
