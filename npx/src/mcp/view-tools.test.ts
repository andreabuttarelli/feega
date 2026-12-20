import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { VIEW_INSTRUCTIONS, viewTools } from './view-tools';

const notes = { title: 'Notes', blocks: [{ kind: 'markdown', text: '# Hi' }] };

let root = '';
let tools: ReturnType<typeof viewTools>;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'feega-view-tools-'));
  tools = viewTools(async () => ({ root }), '/elsewhere');
});

afterEach(() => rm(root, { recursive: true, force: true }));

describe('view tools', () => {
  it('creates a view as a file the editor shows live, and lists it', async () => {
    expect(await tools.feega_view_create.run({ id: 'notes', view: notes })).toEqual({ id: 'notes', file: '.feega/views/notes.json' });

    expect(JSON.parse(await readFile(join(root, '.feega/views/notes.json'), 'utf8'))).toEqual(notes);
    expect(await tools.feega_view_list.run({})).toEqual({ views: [{ id: 'notes', title: 'Notes', description: '', blocks: 1 }] });
  });

  it('rejects a bad spec with the reason and writes nothing', async () => {
    await expect(tools.feega_view_create.run({ id: 'bad', view: { title: 'x', blocks: [{ kind: 'chart', source: { kind: 'collection', id: 'posts' }, x: 'day' }] } })).rejects.toThrow(/blocks\[0\].*x and y/);

    expect(await tools.feega_view_list.run({})).toEqual({ views: [] });
  });

  it('refuses to create over an existing view, and to update a missing one', async () => {
    await tools.feega_view_create.run({ id: 'notes', view: notes });

    await expect(tools.feega_view_create.run({ id: 'notes', view: notes })).rejects.toThrow(/already exists/);
    await expect(tools.feega_view_update.run({ id: 'gone', view: notes })).rejects.toThrow(/No view named "gone"/);
  });

  it('updates a view and reads it back', async () => {
    await tools.feega_view_create.run({ id: 'notes', view: notes });

    await tools.feega_view_update.run({ id: 'notes', view: { ...notes, title: 'Renamed' } });

    expect(await tools.feega_view_get.run({ id: 'notes' })).toEqual({ id: 'notes', view: { title: 'Renamed', description: '', blocks: [{ kind: 'markdown', title: undefined, text: '# Hi', path: undefined }] } });
  });

  it('deletes a view and says when there is none', async () => {
    await tools.feega_view_create.run({ id: 'notes', view: notes });

    expect(await tools.feega_view_delete.run({ id: 'notes' })).toEqual({ id: 'notes', deleted: true });
    await expect(tools.feega_view_delete.run({ id: 'notes' })).rejects.toThrow(/No view named "notes"/);
  });

  it('falls back to the working folder when the editor is not open', async () => {
    const lonely = viewTools(async () => ({}), root);

    await lonely.feega_view_create.run({ id: 'notes', view: notes });

    expect(JSON.parse(await readFile(join(root, '.feega/views/notes.json'), 'utf8'))).toEqual(notes);
  });

  it('teaches the agent the spec, with no code in a view', () => {
    expect(VIEW_INSTRUCTIONS).toMatch(/metric, chart, table, list, markdown/);
    expect(VIEW_INSTRUCTIONS).toMatch(/never code/i);
    expect(tools.feega_view_create.description).toContain(VIEW_INSTRUCTIONS);
  });
});
