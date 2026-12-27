import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { dashboardStore } from './dashboard-store';
import { EditOp, applyViewEdit } from './view-edit';

let root = '';

const md = (text: string, extra: Record<string, unknown> = {}) => ({ kind: 'markdown', text, ...extra });
const seed = (blocks: unknown[]) => dashboardStore(root).save('v', { title: 'Leads', blocks });
const saved = async () => JSON.parse(await readFile(join(root, '.feega/views/v.json'), 'utf8')) as { title: string; icon?: string; blocks: { text?: string; span?: number; id?: string; kind: string }[] };

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'feega-edit-'));
});

afterEach(() => rm(root, { recursive: true, force: true }));

describe('edits a person makes by hand', () => {
  it('moves a card and saves it in the file', async () => {
    await seed([md('a'), md('b'), md('c')]);

    expect(await applyViewEdit(root, 'v', { op: EditOp.Move, from: 2, to: 0 })).toEqual({ ok: true });
    expect((await saved()).blocks.map((b) => b.text)).toEqual(['c', 'a', 'b']);
  });

  it('resizes a card to a number of columns', async () => {
    await seed([md('a'), md('b')]);
    await applyViewEdit(root, 'v', { op: EditOp.Resize, at: 1, columns: 2 });

    expect((await saved()).blocks[1].span).toBe(6);
  });

  it('removes a card and hands it back so it can be put back', async () => {
    await seed([md('a'), md('b')]);
    const done = await applyViewEdit(root, 'v', { op: EditOp.Remove, at: 0 });

    expect(done).toMatchObject({ ok: true, removed: { text: 'a' } });

    await applyViewEdit(root, 'v', { op: EditOp.Add, card: (done as { removed: Record<string, unknown> }).removed, at: 0 });

    expect((await saved()).blocks.map((b) => b.text)).toEqual(['a', 'b']);
  });

  it('renames the view and gives it an icon', async () => {
    await seed([md('a')]);
    await applyViewEdit(root, 'v', { op: EditOp.Rename, title: '  Weekly leads ' });
    await applyViewEdit(root, 'v', { op: EditOp.Icon, icon: 'people' });

    expect(await saved()).toMatchObject({ title: 'Weekly leads', icon: 'people' });
  });

  it('refuses an empty name', async () => {
    await seed([md('a')]);

    expect(await applyViewEdit(root, 'v', { op: EditOp.Rename, title: '   ' })).toEqual({ ok: false, problem: 'A view needs a name' });
  });

  it('gives an interactive card an id that travels with it, so its saved state follows', async () => {
    await seed([md('a'), { kind: 'interactive', html: '<b></b>' }]);
    await applyViewEdit(root, 'v', { op: EditOp.Move, from: 1, to: 0 });

    const [first] = (await saved()).blocks;

    expect(first.kind).toBe('interactive');
    expect(first.id).toMatch(/^[a-z]\w+$/);
  });

  it('saves a version before each edit so a hand edit can be undone from the list', async () => {
    await seed([md('a'), md('b')]);
    await applyViewEdit(root, 'v', { op: EditOp.Move, from: 1, to: 0 });

    expect((await dashboardStore(root).versions('v')).length).toBe(1);
  });

  it('says why it cannot do it, and changes nothing', async () => {
    await seed([md('a')]);

    expect(await applyViewEdit(root, 'v', { op: EditOp.Remove, at: 0 })).toEqual({ ok: false, problem: 'A view keeps at least one card. Delete the view instead' });
    expect(await applyViewEdit(root, 'nothing', { op: EditOp.Move, from: 0, to: 1 })).toEqual({ ok: false, problem: 'No view named "nothing"' });
  });
});
