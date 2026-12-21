import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { dashboardStore } from './dashboard-store';

const markdown = (text: string) => ({ title: 'Notes', blocks: [{ kind: 'markdown', text }] });

let root = '';

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'feega-dash-'));
});

afterEach(() => rm(root, { recursive: true, force: true }));

describe('dashboardStore', () => {
  it('lists nothing in a project without views', async () => {
    expect(await dashboardStore(root).list()).toEqual([]);
  });

  it('saves a dashboard as a view file and lists it', async () => {
    const store = dashboardStore(root);

    expect(await store.save('notes', markdown('# Hi'))).toEqual({ ok: true, id: 'notes' });

    expect(JSON.parse(await readFile(join(root, '.feega/views/notes.json'), 'utf8'))).toMatchObject({ title: 'Notes' });
    expect(await store.list()).toEqual([{ id: 'notes', title: 'Notes', description: '', blocks: 1 }]);
  });

  it('refuses a bad spec and writes nothing', async () => {
    const store = dashboardStore(root);

    expect(await store.save('bad', { title: 'x', blocks: [{ kind: 'script' }] })).toMatchObject({ ok: false, problem: expect.stringMatching(/blocks\[0\].kind/) });

    expect(await store.list()).toEqual([]);
  });

  it.each(['../escape', 'a/b', '', '.hidden', 'with space'])('refuses the id %j', async (id) => {
    expect(await dashboardStore(root).save(id, markdown('x'))).toMatchObject({ ok: false, problem: expect.stringMatching(/id/) });
  });

  it('knows a dashboard by its file, even a broken one, and not an older view', async () => {
    await mkdir(join(root, '.feega/views'), { recursive: true });
    await writeFile(join(root, '.feega/views/broken.json'), JSON.stringify({ title: 'Broken', blocks: [{ kind: 'script' }] }));
    await writeFile(join(root, '.feega/views/old.json'), JSON.stringify({ title: 'Old', source: {}, show: {} }));
    const store = dashboardStore(root);

    expect(await store.has('broken')).toBe(true);
    expect(await store.has('old')).toBe(false);
    expect(await store.has('gone')).toBe(false);
  });

  it('reads a dashboard back and names a missing one', async () => {
    const store = dashboardStore(root);
    await store.save('notes', markdown('x'));

    expect(await store.read('notes')).toMatchObject({ ok: true, dashboard: { title: 'Notes' } });
    expect(await store.read('gone')).toEqual({ ok: false, problem: 'No view named "gone"' });
  });

  it('does not list or overwrite a view of the older kind', async () => {
    await mkdir(join(root, '.feega/views'), { recursive: true });
    await writeFile(join(root, '.feega/views/signups.json'), JSON.stringify({ title: 'Signups', source: { kind: 'files', path: 'a.json', format: 'json' }, show: { shape: 'table' } }));
    const store = dashboardStore(root);

    expect(await store.list()).toEqual([]);
    expect(await store.save('signups', markdown('x'))).toMatchObject({ ok: false, problem: expect.stringMatching(/not a dashboard/) });
  });

  it('shows a broken file in the list with its problem', async () => {
    await mkdir(join(root, '.feega/views'), { recursive: true });
    await writeFile(join(root, '.feega/views/broken.json'), JSON.stringify({ title: 'Broken', blocks: [{ kind: 'script' }] }));

    expect(await dashboardStore(root).list()).toEqual([{ id: 'broken', title: 'broken', description: '', blocks: 0, problem: expect.stringMatching(/blocks\[0\]/) }]);
  });

  it('removes a dashboard and says when there was none', async () => {
    const store = dashboardStore(root);
    await store.save('notes', markdown('x'));

    expect(await store.remove('notes')).toBe(true);
    expect(await store.remove('notes')).toBe(false);
    expect(await store.list()).toEqual([]);
  });
});

describe('pages in the list', () => {
  it('marks a page and whether agents may update it alone', async () => {
    const store = dashboardStore(root);
    await store.save('report', { ...markdown('# Q4'), kind: 'page', autoUpdate: true });
    await store.save('plain', markdown('x'));

    expect(await store.list()).toEqual([
      { id: 'plain', title: 'Notes', description: '', blocks: 1 },
      { id: 'report', title: 'Notes', description: '', blocks: 1, page: true, autoUpdate: true }
    ]);
  });
});
