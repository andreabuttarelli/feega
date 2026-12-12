import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Device, PERSONAS_DIR, type BuyerPersona } from '../personas/persona';
import { personasStore } from './personas-store';

let root = '';

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'personas-'));
});

afterEach(() => rm(root, { recursive: true, force: true }));

const mia: BuyerPersona = { slug: '', name: 'Mia Rossi', role: 'Designer', companyType: 'Agency', goals: 'Find the price', frustrations: '', techSavvy: 4, device: Device.Phone, patience: 2, priceSensitivity: 5, wouldPay: '20 a month', notes: 'Likes docs.' };

describe('personas store', () => {
  it('has no personas in a project without the folder', async () => {
    expect(await personasStore(root).list()).toEqual([]);
  });

  it('writes a persona as a markdown file named after the slug', async () => {
    const saved = await personasStore(root).save(mia);

    expect(saved.slug).toBe('mia-rossi');
    expect(await readFile(join(root, PERSONAS_DIR, 'mia-rossi.md'), 'utf8')).toContain('name: "Mia Rossi"');
  });

  it('reads back the persona it saved, in slug order', async () => {
    const store = personasStore(root);
    await store.save({ ...mia, name: 'Zed' });
    await store.save(mia);

    expect((await store.list()).map((p) => p.slug)).toEqual(['mia-rossi', 'zed']);
    expect((await store.list())[0]).toMatchObject({ role: 'Designer', device: Device.Phone, notes: 'Likes docs.' });
  });

  it('updates the same file when the slug is given', async () => {
    const store = personasStore(root);
    const first = await store.save(mia);
    await store.save({ ...first, name: 'Mia R', role: 'Lead' });

    expect(await readdir(join(root, PERSONAS_DIR))).toEqual(['mia-rossi.md']);
    expect((await store.list())[0]).toMatchObject({ name: 'Mia R', role: 'Lead' });
  });

  it('skips files that are not personas', async () => {
    await mkdir(join(root, PERSONAS_DIR), { recursive: true });
    await writeFile(join(root, PERSONAS_DIR, 'notes.md'), 'just text');
    await writeFile(join(root, PERSONAS_DIR, 'readme.txt'), 'x');

    expect(await personasStore(root).list()).toEqual([]);
  });

  it('removes a persona and refuses a slug that leaves the folder', async () => {
    const store = personasStore(root);
    await store.save(mia);

    await store.remove('mia-rossi');
    await expect(store.remove('../../x')).rejects.toThrow();

    expect(await store.list()).toEqual([]);
  });

  it('tells the watcher when a file changes, also from outside', async () => {
    const store = personasStore(root);
    await mkdir(join(root, PERSONAS_DIR), { recursive: true });
    const seen = new Promise<BuyerPersona[]>((resolve) => {
      const watching = store.watch((list) => (watching.dispose(), resolve(list)));
    });

    const keepWriting = setInterval(() => void writeFile(join(root, PERSONAS_DIR, 'leo.md'), '---\nname: Leo\n---\n'), 200);

    expect((await seen).map((p) => p.slug)).toEqual(['leo']);
    clearInterval(keepWriting);
  });
});
