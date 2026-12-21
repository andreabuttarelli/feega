import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { answer, type Reply } from './files';
import { ItemKind } from './model';

let root = '';
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'boards-'));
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
});
