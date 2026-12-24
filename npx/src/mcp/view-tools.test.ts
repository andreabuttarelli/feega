import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { DISPLAY_INSTRUCTIONS, FUNCTIONS_EXAMPLE, STRIPE_EXAMPLE, VIEW_INSTRUCTIONS, viewTools } from './view-tools';

const growth = JSON.parse(readFileSync(new URL('../../../inspect/test/fixtures/analytics/dashboard.json', import.meta.url), 'utf8'));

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

  it('saves a full analytics dashboard with grid, controls and every analytics block', async () => {
    expect(await tools.feega_view_create.run({ id: 'growth', view: growth })).toEqual({ id: 'growth', file: '.feega/views/growth.json' });
  });

  it('rejects a dashboard with the block and the reason', async () => {
    const view = { ...growth, blocks: [{ kind: 'funnel', source: { kind: 'flows' }, stage: 'kind', steps: ['open'] }] };

    await expect(tools.feega_view_create.run({ id: 'bad', view })).rejects.toThrow('blocks[0].steps needs at least two values of the stage column');
    await expect(tools.feega_view_create.run({ id: 'bad', view: { ...growth, controls: { ranges: ['7d'], range: '90d' } } })).rejects.toThrow('controls.range must be one of the ranges offered: 7d');
  });

  it('refuses to create over an existing view, and to update a missing one', async () => {
    await tools.feega_view_create.run({ id: 'notes', view: notes });

    await expect(tools.feega_view_create.run({ id: 'notes', view: notes })).rejects.toThrow(/already exists/);
    await expect(tools.feega_view_update.run({ id: 'gone', view: notes })).rejects.toThrow(/No view named "gone"/);
  });

  it('updates a view and reads it back', async () => {
    await tools.feega_view_create.run({ id: 'notes', view: notes });

    await tools.feega_view_update.run({ id: 'notes', view: { ...notes, title: 'Renamed' } });

    expect(await tools.feega_view_get.run({ id: 'notes' })).toEqual({ id: 'notes', view: { title: 'Renamed', description: '', controls: null, blocks: [{ kind: 'markdown', title: undefined, span: undefined, section: undefined, text: '# Hi', path: undefined }] } });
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

  it('teaches real data and real actions, with a Stripe example that the store accepts', async () => {
    expect(VIEW_INSTRUCTIONS).toContain('STRIPE_CREATE_REFUND');
    expect(VIEW_INSTRUCTIONS).toContain(JSON.stringify(STRIPE_EXAMPLE));
    expect(VIEW_INSTRUCTIONS).toMatch(/composio/);
    expect(VIEW_INSTRUCTIONS).toMatch(/rowActions/);
    expect(VIEW_INSTRUCTIONS).toMatch(/the user turns actions on/i);
    expect(VIEW_INSTRUCTIONS).toMatch(/never a secret/i);

    await expect(tools.feega_view_create.run({ id: 'stripe', view: STRIPE_EXAMPLE })).resolves.toEqual({ id: 'stripe', file: '.feega/views/stripe.json' });
  });

  it('refuses a view that carries a secret in the open', async () => {
    const leaky = { title: 'x', blocks: [{ kind: 'metric', source: { kind: 'http', url: 'https://api.example.com/x', headers: { authorization: 'Bearer sk_live_1' } } }] };

    await expect(tools.feega_view_create.run({ id: 'leaky', view: leaky })).rejects.toThrow(/headers is not allowed/);
  });

  it('teaches the agent the spec, with no code in a view', () => {
    expect(VIEW_INSTRUCTIONS).toMatch(/metric, chart, funnel, breakdown, cohort, top, donut, table, list, markdown, button, form/);
    expect(VIEW_INSTRUCTIONS).toMatch(/never code/i);
    expect(tools.feega_view_create.description).toContain(VIEW_INSTRUCTIONS);
  });
});

describe('functions in a view', () => {
  it('teaches the contract and the safety rules, with an example spec the store accepts', async () => {
    expect(VIEW_INSTRUCTIONS).toContain(JSON.stringify(FUNCTIONS_EXAMPLE));
    expect(VIEW_INSTRUCTIONS).toMatch(/update\(key, patch\)/);
    expect(VIEW_INSTRUCTIONS).toMatch(/You cannot approve, turn on or confirm anything/);
    expect(await tools.feega_view_create.run({ id: 'posts', view: FUNCTIONS_EXAMPLE })).toEqual({ id: 'posts', file: '.feega/views/posts.json' });
  });

  it('reads a spec back in a form it accepts again', async () => {
    await tools.feega_view_create.run({ id: 'posts', view: FUNCTIONS_EXAMPLE });
    const { view } = (await tools.feega_view_get.run({ id: 'posts' })) as { view: unknown };

    expect(await tools.feega_view_update.run({ id: 'posts', view: JSON.parse(JSON.stringify(view)) })).toEqual({ id: 'posts', file: '.feega/views/posts.json' });
  });

  it('offers no tool that approves, turns on or confirms anything, so an agent cannot', () => {
    expect(Object.keys(tools).filter((name) => /approve|enable|confirm|trust|allow/i.test(name))).toEqual([]);
  });
});

describe('display in a view', () => {
  it('teaches the kinds, the palette and the safety rule, in the instructions the agent reads', () => {
    expect(VIEW_INSTRUCTIONS).toContain(DISPLAY_INSTRUCTIONS);
    expect(DISPLAY_INSTRUCTIONS).toMatch(/gray, orange, blue, green, red, yellow/);
    expect(DISPLAY_INSTRUCTIONS).toMatch(/infer the values/);
    expect(DISPLAY_INSTRUCTIONS).toMatch(/No css, html or script/);
  });

  it('refuses a colour outside the palette with the reason, and accepts the example that uses display', async () => {
    const view = { ...FUNCTIONS_EXAMPLE, blocks: [{ ...(FUNCTIONS_EXAMPLE.blocks[0] as object), display: { status: { kind: 'enum', values: { a: { color: '#f00' } } } } }] };

    await expect(tools.feega_view_create.run({ id: 'x', view })).rejects.toThrow(/display\.status\.values\.a\.color/);
    expect(JSON.stringify(FUNCTIONS_EXAMPLE)).toContain('"display"');
    expect(await tools.feega_view_create.run({ id: 'posts', view: FUNCTIONS_EXAMPLE })).toEqual({ id: 'posts', file: '.feega/views/posts.json' });
  });
});

describe('page views', () => {
  const page = { kind: 'page', title: 'Q4 report', blocks: [{ kind: 'markdown', text: '# Q4' }] };

  it('creates a page, and never lets the agent mark it as auto-update', async () => {
    await tools.feega_view_create.run({ id: 'q4', view: { ...page, autoUpdate: true } });

    const saved = JSON.parse(await readFile(join(root, '.feega/views/q4.json'), 'utf8'));
    expect(saved.kind).toBe('page');
    expect(saved).not.toHaveProperty('autoUpdate');
    expect(await tools.feega_view_list.run({})).toEqual({ views: [{ id: 'q4', title: 'Q4 report', description: '', blocks: 1, page: true, autoUpdate: false }] });
  });

  it('proposes an update to a page and keeps the file as it was', async () => {
    await tools.feega_view_create.run({ id: 'q4', view: page });

    const done = (await tools.feega_view_update.run({ id: 'q4', view: { ...page, blocks: [{ kind: 'markdown', text: '# Q4 final' }] } })) as { proposal: string };

    expect(done).toMatchObject({ id: 'q4', proposed: true, proposal: expect.any(String) });
    expect(await readFile(join(root, '.feega/views/q4.json'), 'utf8')).toContain('# Q4"');
    expect(await readFile(join(root, `.feega/proposals/${done.proposal}.json`), 'utf8')).toContain('Q4 final');
  });

  it('updates a view that is not a page straight away', async () => {
    await tools.feega_view_create.run({ id: 'notes', view: notes });

    expect(await tools.feega_view_update.run({ id: 'notes', view: { ...notes, title: 'More' } })).toEqual({ id: 'notes', file: '.feega/views/notes.json' });
  });

  it('tells the agent how to write a page', () => {
    expect(VIEW_INSTRUCTIONS).toMatch(/"kind": "page"/);
    expect(VIEW_INSTRUCTIONS).toMatch(/callout/);
    expect(VIEW_INSTRUCTIONS).toMatch(/proposal/);
    expect(VIEW_INSTRUCTIONS).toMatch(/share/i);
  });
});


describe('a tab of cards', () => {
  const tab = { title: 'Leads', icon: 'people', blocks: [{ kind: 'markdown', text: 'a' }, { kind: 'markdown', text: 'b' }] };
  const textsNow = async () => ((await tools.feega_view_get.run({ id: 'leads' })) as { view: { blocks: { text: string }[] } }).view.blocks.map((b) => b.text);

  it('changes one card and leaves the rest', async () => {
    await tools.feega_view_create.run({ id: 'leads', view: tab });
    await tools.feega_view_card_update.run({ id: 'leads', at: 1, patch: { text: 'B', span: 6 } });

    expect(await textsNow()).toEqual(['a', 'B']);
  });

  it('adds, moves and deletes a card', async () => {
    await tools.feega_view_create.run({ id: 'leads', view: tab });
    await tools.feega_view_card_add.run({ id: 'leads', card: { kind: 'markdown', text: 'c' } });
    await tools.feega_view_card_move.run({ id: 'leads', from: 2, to: 0 });
    await tools.feega_view_card_delete.run({ id: 'leads', at: 1 });

    expect(await textsNow()).toEqual(['c', 'b']);
  });

  it('keeps versions and goes back', async () => {
    await tools.feega_view_create.run({ id: 'leads', view: tab });
    await tools.feega_view_card_delete.run({ id: 'leads', at: 0 });
    const { versions } = (await tools.feega_view_versions.run({ id: 'leads' })) as { versions: { version: number }[] };
    await tools.feega_view_revert.run({ id: 'leads', version: versions[0].version });

    expect(await textsNow()).toEqual(['a', 'b']);
  });

  it('says what is wrong before showing, naming the env variable and never a value', async () => {
    await tools.feega_view_create.run({ id: 'leads', view: { title: 'L', blocks: [{ kind: 'table', source: { kind: 'http', url: 'https://api.example.com/x', secrets: { authorization: { secret: 'LEADS_KEY' } } } }] } });

    expect(JSON.stringify(await tools.feega_view_check.run({ id: 'leads' }))).toContain('LEADS_KEY');
  });

  it('teaches when a tab is worth it, to start small and to use real data', () => {
    expect(VIEW_INSTRUCTIONS).toMatch(/only for something the person comes back to/);
    expect(VIEW_INSTRUCTIONS).toMatch(/Start small/);
    expect(VIEW_INSTRUCTIONS).toMatch(/never write a number you did not read/);
    expect(VIEW_INSTRUCTIONS).toMatch(/never ask for the value/);
  });
});
