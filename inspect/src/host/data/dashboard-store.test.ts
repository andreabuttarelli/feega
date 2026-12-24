import { mkdtemp, readFile, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { dashboardStore, HISTORY_KEPT, STATE_KEY_MAX_BYTES } from './dashboard-store';

let root = '';
let store: ReturnType<typeof dashboardStore>;

const view = (text: string) => ({ title: 'Leads', blocks: [{ kind: 'markdown', text }] });

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'feega-store-'));
  store = dashboardStore(root);
});

afterEach(() => rm(root, { recursive: true, force: true }));

describe('view versions', () => {
  it('keeps the text a save replaced, and nothing for the first save', async () => {
    await store.save('leads', view('one'));
    expect(await store.versions('leads')).toEqual([]);

    await store.save('leads', view('two'));
    const kept = await store.versions('leads');

    expect(kept).toHaveLength(1);
    expect(kept[0]).toMatchObject({ version: 1, title: 'Leads', cards: 1 });
  });

  it('does not keep a save that changed nothing', async () => {
    await store.save('leads', view('one'));
    await store.save('leads', view('one'));

    expect(await store.versions('leads')).toEqual([]);
  });

  it('goes back to an earlier version and keeps the one it leaves', async () => {
    await store.save('leads', view('one'));
    await store.save('leads', view('two'));

    expect(await store.revert('leads', 1)).toEqual({ ok: true, id: 'leads' });
    expect(JSON.parse(await readFile(join(root, '.feega/views/leads.json'), 'utf8'))).toEqual(view('one'));
    expect((await store.versions('leads')).length).toBe(2);
  });

  it('says which versions exist when one is missing', async () => {
    await store.save('leads', view('one'));

    expect(await store.revert('leads', 4)).toEqual({ ok: false, problem: 'No version 4 of "leads"' });
  });

  it('keeps only the latest versions', async () => {
    for (let n = 0; n <= HISTORY_KEPT + 5; n += 1) {
      await store.save('leads', view(`t${n}`));
    }

    expect((await store.versions('leads')).length).toBe(HISTORY_KEPT);
  });

  it('does not list the history as a view', async () => {
    await store.save('leads', view('one'));
    await store.save('leads', view('two'));

    expect((await store.list()).map((row) => row.id)).toEqual(['leads']);
  });

  it('removes the history and the state with the view', async () => {
    await store.save('leads', view('one'));
    await store.save('leads', view('two'));
    await store.setState('leads', 'k', 1);
    await store.remove('leads');

    expect(await readdir(join(root, '.feega/views'))).toEqual([]);
  });
});

describe('card state', () => {
  it('saves a small state apart from the view and reads it back', async () => {
    await store.save('leads', view('one'));

    expect(await store.setState('leads', 'calc', { seats: 3 })).toEqual({ ok: true });
    expect(await store.stateOf('leads')).toEqual({ calc: { seats: 3 } });
    expect(JSON.parse(await readFile(join(root, '.feega/views/leads.json'), 'utf8'))).toEqual(view('one'));
  });

  it('refuses a state that is too big', async () => {
    await store.save('leads', view('one'));
    const big = 'x'.repeat(STATE_KEY_MAX_BYTES + 1);

    expect(await store.setState('leads', 'calc', big)).toMatchObject({ ok: false });
    expect(await store.stateOf('leads')).toEqual({});
  });

  it('is empty for a view that has none', async () => {
    expect(await store.stateOf('nothing')).toEqual({});
  });
});
