import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { answer, type Reply } from './files';
import { ItemKind } from './model';

let root = '';
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'boards-'));
  writeFileSync(join(root, 'package.json'), JSON.stringify({ dependencies: { react: '19' } }));
});

const ok = async (ask: Parameters<typeof answer>[1]): Promise<Extract<Reply, { ok: true }>> => {
  const reply = await answer(root, ask);
  if (!reply.ok) {
    throw new Error(reply.reason);
  }

  return reply;
};

const created = async (title = 'Pricing') => (await ok({ op: 'create', title })).board!;

describe('boards on disk', () => {
  it('creates a board as files in the project', async () => {
    const board = await created();

    expect(board.id).toBe('pricing');
    expect(readdirSync(join(root, '.feega/boards/pricing'))).toEqual(['board.json']);
  });

  it('keeps each item content in its own file so edits to different items do not conflict', async () => {
    const board = await created();
    await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Text, content: 'one', id: 'a' } });
    await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Doc, content: '# two', id: 'b' } });
    await ok({ op: 'update', board: board.id, id: 'a', patch: { content: 'one!' } });

    const dir = join(root, '.feega/boards/pricing');
    expect(readFileSync(join(dir, 'a.txt'), 'utf8')).toBe('one!');
    expect(readFileSync(join(dir, 'b.md'), 'utf8')).toBe('# two');
    expect(JSON.parse(readFileSync(join(dir, 'board.json'), 'utf8')).items).toHaveLength(2);
  });

  it('places a new item under the existing ones and reads everything back', async () => {
    const board = await created();
    const first = (await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Text, content: 'hi' } })).item!;
    const second = (await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Text, content: 'yo' } })).item!;
    const [read] = (await ok({ op: 'list' })).boards!;

    expect(second.y).toBe(first.y + first.h + 40);
    expect(read.items.map((one) => one.content)).toEqual(['hi', 'yo']);
  });

  it('stores an image as a file and reads it back as a data url', async () => {
    const board = await created();
    const data = `data:image/png;base64,${Buffer.from('png!').toString('base64')}`;
    const item = (await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Image, content: data } })).item!;

    expect(readFileSync(join(root, '.feega/boards/pricing', item.source)).toString()).toBe('png!');
    expect((await ok({ op: 'list' })).boards![0].items[0].content).toBe(data);
  });

  it('gives a picture its own proportion when no size is asked', async () => {
    const board = await created();
    const head = Buffer.alloc(24);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(head);
    head.writeUInt32BE(2000, 16);
    head.writeUInt32BE(2046, 20);
    const item = (await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Image, content: `data:image/png;base64,${head.toString('base64')}` } })).item!;

    expect(item.w / item.h).toBeCloseTo(2000 / 2046, 2);
  });

  it('moves several items at once, reorders and removes with their files', async () => {
    const board = await created();
    await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Text, content: 'a', id: 'a' } });
    await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Text, content: 'b', id: 'b' } });
    await ok({ op: 'place', board: board.id, boxes: [{ id: 'a', x: -50, y: -20, w: 100, h: 40 }, { id: 'b', x: 9, y: 9, w: 10, h: 10 }] });
    await ok({ op: 'order', board: board.id, ids: ['b', 'a'] });
    await ok({ op: 'remove', board: board.id, ids: ['a'] });

    const [read] = (await ok({ op: 'list' })).boards!;
    expect(read.items.map((one) => one.id)).toEqual(['b']);
    expect(readdirSync(join(root, '.feega/boards/pricing')).sort()).toEqual(['b.txt', 'board.json']);
  });

  it('renames and deletes a board', async () => {
    const board = await created();
    await ok({ op: 'rename', board: board.id, title: 'Checkout' });
    expect((await ok({ op: 'list' })).boards![0].title).toBe('Checkout');
    await ok({ op: 'delete', board: board.id });
    expect((await ok({ op: 'list' })).boards).toEqual([]);
  });

  it('refuses ids that could leave the boards folder', async () => {
    expect(await answer(root, { op: 'delete', board: '../..' })).toMatchObject({ ok: false });
    const board = await created();
    expect(await answer(root, { op: 'add', board: board.id, item: { kind: ItemKind.Text, content: 'x', id: '../x' } })).toMatchObject({ ok: false });
  });

  it('survives two writers adding at the same time', async () => {
    const board = await created();
    await Promise.all(['a', 'b', 'c', 'd'].map((id) => ok({ op: 'add', board: board.id, item: { kind: ItemKind.Text, content: id, id } })));

    expect((await ok({ op: 'list' })).boards![0].items).toHaveLength(4);
  });

  it('keeps a frame as a code file and writes its exports beside it', async () => {
    const board = await created();
    await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Frame, content: 'export default () => <div />', id: 'poster' } });
    const png = Buffer.from('png').toString('base64');
    const done = await ok({ op: 'export', board: board.id, id: 'poster', scale: 2, png });

    const dir = join(root, '.feega/boards/pricing');
    expect(readFileSync(join(dir, 'poster.tsx'), 'utf8')).toBe('export default () => <div />');
    expect(done.file).toBe('.feega/boards/pricing/exports/poster@2x.png');
    expect(readFileSync(join(root, done.file!), 'utf8')).toBe('png');
  });

  it('copies an export to Downloads without replacing a file already there', async () => {
    const downloads = join(root, 'Downloads');
    vi.stubEnv('FEEGA_DOWNLOADS', downloads);
    const board = await created();
    await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Frame, content: 'export default () => <div />', id: 'poster' } });
    const png = Buffer.from('png').toString('base64');
    const first = await ok({ op: 'export', board: board.id, id: 'poster', scale: 1, png, downloads: true });
    const second = await ok({ op: 'export', board: board.id, id: 'poster', scale: 1, png, downloads: true });
    vi.unstubAllEnvs();

    expect(first.saved).toBe(join(downloads, 'poster@1x.png'));
    expect(second.saved).toBe(join(downloads, 'poster@1x-2.png'));
    expect(readFileSync(first.saved!, 'utf8')).toBe('png');
  });

  it('reads the element tree of a frame from its file', async () => {
    const board = await created();
    await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Frame, content: 'export default () => <div><h1>Hi</h1></div>', id: 'poster' } });
    const { tree } = await ok({ op: 'tree', board: board.id, id: 'poster' });

    expect(tree).toMatchObject({ ok: true });
    expect(tree!.ok && tree!.rows[0].children[0]).toMatchObject({ name: 'Hi', source: { file: '.feega/boards/pricing/poster.tsx', line: 1, col: 27 } });
  });

  it('reads a changed frame again and an unchanged one as the same tree', async () => {
    const board = await created();
    await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Frame, content: 'export default () => <div />', id: 'poster' } });
    const first = await ok({ op: 'tree', board: board.id, id: 'poster' });
    const same = await ok({ op: 'tree', board: board.id, id: 'poster' });
    await ok({ op: 'update', board: board.id, id: 'poster', patch: { content: 'export default () => <section />' } });
    const changed = await ok({ op: 'tree', board: board.id, id: 'poster' });

    expect(same.stamp).toBe(first.stamp);
    expect(changed.stamp).not.toBe(first.stamp);
    expect(changed.tree!.ok && changed.tree!.rows[0].tag).toBe('section');
  });

  it('answers a broken frame with its own reason and keeps the others readable', async () => {
    const board = await created();
    await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Frame, content: 'export default () => <div><h1>x</div>', id: 'bad' } });
    await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Frame, content: 'export default () => <div />', id: 'good' } });
    const [bad, good] = await Promise.all([ok({ op: 'tree', board: board.id, id: 'bad' }), ok({ op: 'tree', board: board.id, id: 'good' })]);

    expect(bad.tree).toMatchObject({ ok: false });
    expect(good.tree).toMatchObject({ ok: true });
  });

  it('has no inner tree for a native item', async () => {
    const board = await created();
    await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Text, content: 'one', id: 'a' } });

    expect(await answer(root, { op: 'tree', board: board.id, id: 'a' })).toMatchObject({ ok: false });
  });

  it('keeps the name of an item and lets it be changed', async () => {
    const board = await created();
    const frame = (await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Frame, content: 'export default () => <div />', name: 'Pricing poster' } })).item!;

    expect(frame.name).toBe('Pricing poster');
    expect((await ok({ op: 'list' })).boards![0].items[0].name).toBe('Pricing poster');

    await ok({ op: 'update', board: board.id, id: frame.id, patch: { name: '  Launch  ' } });

    expect((await ok({ op: 'list' })).boards![0].items[0].name).toBe('Launch');
  });

  it('hides and locks an item and lets it be shown and unlocked again', async () => {
    const board = await created();
    const item = (await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Text, content: 'a' } })).item!;

    await ok({ op: 'update', board: board.id, id: item.id, patch: { hidden: true, locked: true } });
    expect((await ok({ op: 'list' })).boards![0].items[0]).toMatchObject({ hidden: true, locked: true });

    await ok({ op: 'update', board: board.id, id: item.id, patch: { hidden: false } });
    const after = (await ok({ op: 'list' })).boards![0].items[0];

    expect(after.hidden).toBeUndefined();
    expect(after.locked).toBe(true);
  });

  it('drops the name when it is cleared', async () => {
    const board = await created();
    const frame = (await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Text, content: 'a', name: 'x' } })).item!;

    await ok({ op: 'update', board: board.id, id: frame.id, patch: { name: ' ' } });

    expect((await ok({ op: 'list' })).boards![0].items[0].name).toBeUndefined();
  });

  it('keeps an app view as its own state file and refuses content that is not a view', async () => {
    const board = await created();
    const state = JSON.stringify({ route: '/pricing', device: 'phone', scroll: { top: 1200, inner: [] }, steps: [] });

    const item = (await ok({ op: 'add', board: board.id, item: { kind: ItemKind.View, content: state, id: 'v1', w: 390, h: 844 } })).item!;
    const refused = await answer(root, { op: 'add', board: board.id, item: { kind: ItemKind.View, content: '{"route":"nope"}' } });
    await ok({ op: 'update', board: board.id, id: 'v1', patch: { content: state.replace('1200', '300') } });

    expect(item.source).toBe('v1.json');
    expect(refused).toMatchObject({ ok: false });
    expect(JSON.parse(readFileSync(join(root, '.feega/boards', board.id, 'v1.json'), 'utf8')).scroll.top).toBe(300);
  });
});

describe('component items', () => {
  const spec = (file = 'src/Button.tsx') => JSON.stringify({ file, export: 'Button', variants: [{ name: 'Default', props: {} }] });

  it('stores the variants as the item file', async () => {
    const board = await created();
    const item = (await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Component, content: spec() } })).item!;

    expect(item.source.endsWith('.json')).toBe(true);
    expect(JSON.parse(readFileSync(join(root, '.feega/boards/pricing', item.source), 'utf8')).variants).toHaveLength(1);
  });

  it('refuses a component that points outside the project', async () => {
    const board = await created();
    const reply = await answer(root, { op: 'add', board: board.id, item: { kind: ItemKind.Component, content: spec('../x.tsx') } });

    expect(reply.ok).toBe(false);
  });

  it('reads the tree from the component own source, not the board file', async () => {
    mkdirSync(join(root, 'src'));
    writeFileSync(join(root, 'src/Button.tsx'), 'export const Button = () => <button><span>Go</span></button>;\n');
    const board = await created();
    const item = (await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Component, content: spec() } })).item!;
    const reply = await ok({ op: 'tree', board: board.id, id: item.id });

    expect(reply.tree?.ok && reply.tree.rows[0].source?.file).toBe('src/Button.tsx');
  });

  it('has no static elements for a Vue or Svelte file, the live page shows them once the item is open', async () => {
    mkdirSync(join(root, 'src'));
    writeFileSync(join(root, 'src/Button.vue'), '<template><button>Go</button></template>\n');
    const board = await created();
    const item = (await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Component, content: spec('src/Button.vue') } })).item!;
    const reply = await ok({ op: 'tree', board: board.id, id: item.id });

    expect(reply.tree).toEqual({ ok: true, rows: [], stamp: expect.any(String) });
  });
});

describe('the folder of a board follows its title while the board is new', () => {
  it('moves an empty board to the folder of its new name', async () => {
    const board = (await ok({ op: 'create', title: 'Untitled board' })).board!;
    const renamed = (await ok({ op: 'rename', board: board.id, title: 'Pricing redesign' })).board!;

    expect(renamed).toMatchObject({ id: 'pricing-redesign', title: 'Pricing redesign' });
    expect(readdirSync(join(root, '.feega/boards'))).toEqual(['pricing-redesign']);
    expect((await ok({ op: 'list' })).boards![0]).toMatchObject({ id: 'pricing-redesign', title: 'Pricing redesign' });
  });

  it('numbers the folder when the name is taken', async () => {
    await ok({ op: 'create', title: 'Pricing redesign' });
    const board = (await ok({ op: 'create', title: 'Untitled board' })).board!;

    expect((await ok({ op: 'rename', board: board.id, title: 'Pricing redesign' })).board!.id).toBe('pricing-redesign-2');
  });

  it('keeps the folder of a board that already has items, so links and other work do not break', async () => {
    const board = (await ok({ op: 'create', title: 'Untitled board' })).board!;
    await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Text, content: 'a', id: 'a' } });
    const renamed = await ok({ op: 'rename', board: board.id, title: 'Pricing redesign' });

    expect(renamed.board).toBeUndefined();
    expect(readdirSync(join(root, '.feega/boards'))).toEqual(['untitled-board']);
    expect((await ok({ op: 'list' })).boards![0]).toMatchObject({ id: 'untitled-board', title: 'Pricing redesign' });
  });

  it('keeps the folder of a board that was named on purpose and is renamed later', async () => {
    const board = (await ok({ op: 'create', title: 'Pricing' })).board!;
    const renamed = await ok({ op: 'rename', board: board.id, title: 'Pricing v2' });

    expect(renamed.board).toBeUndefined();
    expect(readdirSync(join(root, '.feega/boards'))).toEqual(['pricing']);
  });
});

describe('frames in the framework of the project', () => {
  const project = (deps: Record<string, string>) => {
    writeFileSync(join(root, 'package.json'), JSON.stringify({ devDependencies: deps }));
    symlinkSync(join(process.cwd(), 'node_modules'), join(root, 'node_modules'));
  };

  const SVELTE_FRAME = '<div style="width: 1080px; height: 1350px"><h1>Hi</h1></div>\n';

  it('tells the list which frames the project can have', async () => {
    project({ svelte: '5' });

    expect((await ok({ op: 'list' })).frames).toEqual({ ok: true, flavor: 'svelte', ext: 'svelte' });
  });

  it('keeps a Svelte frame as a svelte file whatever extension was asked', async () => {
    project({ svelte: '5' });
    const board = await created();
    const item = (await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Frame, content: SVELTE_FRAME, id: 'poster', ext: 'tsx' } })).item!;

    expect(item.source).toBe('poster.svelte');
    expect(readFileSync(join(root, '.feega/boards/pricing/poster.svelte'), 'utf8')).toBe(SVELTE_FRAME);
  });

  it('keeps a Vue frame as a vue file', async () => {
    project({ vue: '3' });
    const board = await created();
    const item = (await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Frame, content: '<template><div style="width: 10px; height: 10px" /></template>', id: 'poster' } })).item!;

    expect(item.source).toBe('poster.vue');
  });

  it('refuses React code in a Svelte project and names the framework', async () => {
    project({ svelte: '5' });
    const board = await created();
    const reply = await answer(root, { op: 'add', board: board.id, item: { kind: ItemKind.Frame, content: 'export default () => <div />' } });

    expect(reply).toMatchObject({ ok: false, reason: expect.stringContaining('Svelte') });
  });

  it('refuses to save React code over a Svelte frame', async () => {
    project({ svelte: '5' });
    const board = await created();
    await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Frame, content: SVELTE_FRAME, id: 'poster' } });

    expect(await answer(root, { op: 'update', board: board.id, id: 'poster', patch: { content: 'export default () => <div />' } })).toMatchObject({ ok: false });
  });

  it('keeps a frame as plain html in a project of another framework', async () => {
    project({ astro: '5' });
    const board = await created();

    expect((await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Frame, content: SVELTE_FRAME, id: 'poster' } })).item!.source).toBe('poster.html');
  });

  it('reads the element tree of a Svelte frame from its file', async () => {
    project({ svelte: '5' });
    const board = await created();
    await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Frame, content: SVELTE_FRAME, id: 'poster' } });
    const { tree } = await ok({ op: 'tree', board: board.id, id: 'poster' });

    expect(tree!.ok && tree!.rows[0].children[0]).toMatchObject({ name: 'Hi', source: { file: '.feega/boards/pricing/poster.svelte', line: 1, col: 44 } });
  });
});

describe('where new items land', () => {
  it('never lands on top of an item, even at a spot the agent asked for', async () => {
    const board = await created();
    await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Text, content: 'a', id: 'a', x: 0, y: 0, w: 200, h: 100 } });

    const { item } = await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Doc, content: '# p', id: 'p', x: 50, y: 20, w: 300, h: 200 } });

    expect(item!.x).toBe(240);
    expect(item!.y).toBe(20);
  });

  it('lands next to the items it is asked to sit beside', async () => {
    const board = await created();
    await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Text, content: 'a', id: 'a', x: 0, y: 0, w: 200, h: 100 } });
    await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Text, content: 'b', id: 'b', x: 0, y: 300, w: 200, h: 100 } });

    const { item } = await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Doc, content: '# p', id: 'p', nextTo: ['a', 'b'], w: 300, h: 200 } });

    expect([item!.x, item!.y]).toEqual([240, 0]);
  });

  it('refuses to sit beside an item that does not exist', async () => {
    const board = await created();

    const reply = await answer(root, { op: 'add', board: board.id, item: { kind: ItemKind.Doc, content: '# p', id: 'p', nextTo: ['ghost'] } });

    expect(reply.ok).toBe(false);
  });
});

describe('two processes on one board', () => {
  const apart = async () => {
    vi.resetModules();

    return (await import('./files')).answer;
  };

  it('keeps every item when two processes add at once', async () => {
    const board = await created();
    const [one, two] = [await apart(), await apart()];
    const adds = Array.from({ length: 12 }, (_, n) => (n % 2 ? two : one)(root, { op: 'add', board: board.id, item: { kind: ItemKind.Text, content: `t${n}`, id: `t${n}` } }));
    await Promise.all(adds);

    const [read] = (await ok({ op: 'list' })).boards!;
    expect(read.items.map((item) => item.id).sort()).toEqual(Array.from({ length: 12 }, (_, n) => `t${n}`).sort());
  });

  it('keeps a move, an edit and a delete made by different processes', async () => {
    const board = await created();
    for (const id of ['a', 'b', 'c']) {
      await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Text, content: id, id } });
    }
    const [one, two] = [await apart(), await apart()];
    await Promise.all([one(root, { op: 'place', board: board.id, boxes: [{ id: 'a', x: 500, y: 500, w: 100, h: 100 }] }), two(root, { op: 'remove', board: board.id, ids: ['c'] }), one(root, { op: 'update', board: board.id, id: 'b', patch: { content: 'b!' } })]);

    const [read] = (await ok({ op: 'list' })).boards!;
    expect(read.items.map((item) => item.id)).toEqual(['a', 'b']);
    expect(read.items[0].x).toBe(500);
    expect(read.items[1].content).toBe('b!');
  });

  it('keeps both versions of a document edited on both sides', async () => {
    const board = await created();
    await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Doc, content: '# plan', id: 'plan' } });
    await ok({ op: 'update', board: board.id, id: 'plan', patch: { content: '# plan by Claude' } });

    const reply = await ok({ op: 'update', board: board.id, id: 'plan', patch: { content: '# plan by me', base: '# plan' } });

    const [read] = (await ok({ op: 'list' })).boards!;
    expect(reply.conflict).toBeTruthy();
    expect(read.items.find((item) => item.id === 'plan')!.content).toBe('# plan by me');
    expect(read.items.find((item) => item.id === reply.conflict)!.content).toBe('# plan by Claude');
  });

  it('writes without a conflict when the base is what is on disk', async () => {
    const board = await created();
    await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Doc, content: '# plan', id: 'plan' } });

    const reply = await ok({ op: 'update', board: board.id, id: 'plan', patch: { content: '# plan 2', base: '# plan' } });

    expect(reply.conflict).toBeUndefined();
    expect((await ok({ op: 'list' })).boards![0].items).toHaveLength(1);
  });
});

describe('frames in a folder without an app', () => {
  const HTML_FRAME = '<div style="width: 1080px; height: 1350px; display: flex">\n  <h1 class="big">Hello</h1>\n</div>\n';

  beforeEach(() => rmSync(join(root, 'package.json')));

  it('keeps a frame as an html file and reads its layers', async () => {
    const board = await created();
    const item = (await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Frame, content: HTML_FRAME, id: 'poster' } })).item!;
    const { tree } = await ok({ op: 'tree', board: board.id, id: 'poster' });

    expect(item.source).toBe('poster.html');
    expect(tree!.ok && tree!.rows[0]).toMatchObject({ tag: 'div', display: 'flex', children: [{ name: 'Hello', source: { file: '.feega/boards/pricing/poster.html', line: 2, col: 3 } }] });
  });

  it('refuses component code, which nothing here can draw', async () => {
    const board = await created();
    const reply = await answer(root, { op: 'add', board: board.id, item: { kind: ItemKind.Frame, content: 'export default () => <div />' } });

    expect(!reply.ok && reply.reason).toContain('plain HTML');
  });

  it('still edits its html frames after an app appears', async () => {
    const board = await created();
    await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Frame, content: HTML_FRAME, id: 'poster' } });
    writeFileSync(join(root, 'package.json'), JSON.stringify({ dependencies: { react: '19' } }));

    await ok({ op: 'update', board: board.id, id: 'poster', patch: { content: HTML_FRAME.replace('Hello', 'Hi') } });

    expect(readFileSync(join(root, '.feega/boards/pricing/poster.html'), 'utf8')).toContain('Hi');
    expect((await ok({ op: 'list' })).frames).toMatchObject({ ok: true, ext: 'tsx' });
  });
});

describe('shape and connector items', () => {
  const shape = (kind = 'rect', fill = 'blue') => JSON.stringify({ shape: kind, title: 'Box', text: 'Hello', fill });

  it('keeps shape and connector content in json files', async () => {
    const board = await created();
    const box = (await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Shape, content: shape(), id: 's1' } })).item!;
    const ends = { from: { item: 's1', side: 'e', x: 0, y: 0 }, to: { item: null, side: null, x: 200, y: 100 }, route: 'elbow', label: '', startArrow: false, endArrow: true };
    const line = (await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Connector, content: JSON.stringify(ends), id: 'c1' } })).item!;
    const dir = join(root, '.feega/boards/pricing');

    expect(box.source).toBe('s1.json');
    expect(line.source).toBe('c1.json');
    expect(JSON.parse(readFileSync(join(dir, 's1.json'), 'utf8')).shape).toBe('rect');
    expect(JSON.parse(readFileSync(join(dir, 'c1.json'), 'utf8')).from.item).toBe('s1');
  });

  it('refuses bad shape and connector content', async () => {
    const board = await created();

    expect(await answer(root, { op: 'add', board: board.id, item: { kind: ItemKind.Shape, content: '{"shape":"blob"}' } })).toMatchObject({ ok: false });
    expect(await answer(root, { op: 'add', board: board.id, item: { kind: ItemKind.Connector, content: '{"route":"nope"}' } })).toMatchObject({ ok: false });
  });

  it('updates a shape and a connector in place', async () => {
    const board = await created();
    await ok({ op: 'add', board: board.id, item: { kind: ItemKind.Shape, content: shape(), id: 's1' } });

    await ok({ op: 'update', board: board.id, id: 's1', patch: { content: shape('ellipse', 'green') } });

    expect(JSON.parse(readFileSync(join(root, '.feega/boards/pricing/s1.json'), 'utf8'))).toMatchObject({ shape: 'ellipse', fill: 'green' });
    expect(await answer(root, { op: 'update', board: board.id, id: 's1', patch: { content: '{"shape":"blob"}' } })).toMatchObject({ ok: false });
  });
});
