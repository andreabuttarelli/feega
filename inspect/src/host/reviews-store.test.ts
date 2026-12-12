import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { REVIEWS_FILE, ReviewStatus } from '../personas/reviews';
import { Severity } from '../webview/swarm-scenario';
import { reviewsStore } from './reviews-store';

let root = '';
let tick = 0;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'reviews-'));
  tick = 0;
});

afterEach(() => rm(root, { recursive: true, force: true }));

const store = () => reviewsStore(root, { now: () => 1000 + ++tick, newId: () => `n${tick}` });
const draft = { route: '/pricing', persona: 'mia', source: 'src/pricing.svelte:4', text: 'Price hidden', severity: Severity.Friction };

describe('reviews store', () => {
  it('has no notes in a fresh project', async () => {
    expect(await store().list()).toEqual([]);
  });

  it('stores a note in the shared project file', async () => {
    const added = await store().add(draft);

    expect(added).toMatchObject({ ...draft, status: ReviewStatus.Open });
    expect(await store().list()).toEqual([added]);
  });

  it('updates the text of a note by id, so a re-review keeps one note', async () => {
    const first = await store().add(draft);
    await store().add({ ...draft, text: 'other' });

    const next = await store().update(first.id, { text: 'Price still hidden' });

    expect(next?.text).toBe('Price still hidden');
    expect(await store().list()).toHaveLength(2);
  });

  it('resolves a note', async () => {
    const first = await store().add(draft);

    await store().update(first.id, { status: ReviewStatus.Resolved });

    expect((await store().list())[0].status).toBe(ReviewStatus.Resolved);
  });

  it('answers null for an unknown id', async () => {
    expect(await store().update('nope', { text: 'x' })).toBeNull();
  });

  it('marks the notes of an edited file as maybe fixed', async () => {
    await store().add(draft);

    const changed = await store().edited('src/pricing.svelte', []);

    expect(changed).toBe(true);
    expect((await store().list())[0].status).toBe(ReviewStatus.MaybeFixed);
    expect(await store().edited('src/pricing.svelte', [])).toBe(false);
  });

  it('removes a note', async () => {
    const first = await store().add(draft);

    await store().remove(first.id);

    expect(await store().list()).toEqual([]);
  });

  it('tells the watcher when the file changes from outside', async () => {
    await mkdir(join(root, '.feega'), { recursive: true });
    const seen = new Promise<number>((resolve) => {
      const watching = store().watch((list) => (watching.dispose(), resolve(list.length)));
    });

    const written = [{ ...draft, id: 'x', status: 'open', at: 1 }];
    const keepWriting = setInterval(() => void writeFile(join(root, REVIEWS_FILE), JSON.stringify(written)), 200);

    expect(await seen).toBe(1);
    clearInterval(keepWriting);
  });
});
