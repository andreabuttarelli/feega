import { describe, expect, it } from 'vitest';
import { ItemKind, type Item } from '../../../packages/boards/src/model';
import { RowState, type LayerNode } from '../messages';
import { LOADING, Load, answered, boardNodes, componentRowsOf, frameRowsOf, innerFileOf, settled, unanswered, variantOfSource, type ItemTree } from './board-tree';

const BOARD = 'launch';

const FILE = `.feega/boards/${BOARD}/post.tsx`;

const item = (id: string, kind: ItemKind, source = `${id}.tsx`): Item => ({ id, kind, x: 0, y: 0, w: 100, h: 100, author: null, source, content: '' });

const row = (name: string, file: string, line: number, col: number, children: LayerNode[] = []): LayerNode => ({ name, tag: 'div', display: 'block', direction: 'row', position: 'static', source: { file, line, col }, component: false, count: 1, instance: 0, children });

const describeItem = (one: Item) => ({ name: one.id, tag: 'section' });

const ready = (rows: LayerNode[]): ItemTree => ({ load: Load.Ready, rows, stamp: 'a', reason: '' });

const keys = (nodes: LayerNode[]): string[] => nodes.flatMap((node) => [`${node.source!.file}:${node.source!.line}:${node.source!.col}`, ...keys(node.children)]);

const POST = [item('post', ItemKind.Frame)];

describe('board tree', () => {
  it('lets a frame and an app view be renamed in the tree, not a note', () => {
    const items = [item('f', ItemKind.Frame), item('v', ItemKind.View, 'v.json'), item('t', ItemKind.Text, 't.txt')];

    const nodes = boardNodes({ id: BOARD, items }, {}, null, describeItem);

    expect(nodes.map((node) => node.renameId)).toEqual([undefined, 'v', 'f']);
  });

  it('lists the topmost item first and keeps native items as leaves', () => {
    const items = [item('a', ItemKind.Text, 'a.txt'), item('b', ItemKind.Doc, 'b.md')];

    const nodes = boardNodes({ id: BOARD, items }, {}, null, describeItem);

    expect(nodes.map((node) => node.name)).toEqual(['b', 'a']);
    expect(nodes.every((node) => node.children.length === 0 && node.state === undefined)).toBe(true);
  });

  it('shows the elements of a frame under its row', () => {
    const rows = [row('Stack', FILE, 3, 5, [row('Headline', FILE, 4, 7)])];

    const [frame] = boardNodes({ id: BOARD, items: POST }, { post: ready(rows) }, null, describeItem);

    expect(frame.children.map((node) => node.name)).toEqual(['Stack']);
    expect(frame.children[0].children.map((node) => node.name)).toEqual(['Headline']);
  });

  it('shows a frame that is still reading and one that cannot be read on their own rows', () => {
    const items = [item('slow', ItemKind.Frame), item('bad', ItemKind.Frame), item('fine', ItemKind.Frame)];
    const trees = { slow: { load: Load.Loading, rows: [], stamp: '', reason: '' }, bad: { load: Load.Failed, rows: [], stamp: '', reason: 'Unexpected token' }, fine: ready([row('Stack', FILE, 2, 3)]) };

    const nodes = boardNodes({ id: BOARD, items }, trees, null, describeItem);

    expect(nodes.map((node) => [node.name, node.state, node.note])).toEqual([
      ['fine', undefined, undefined],
      ['bad', RowState.Failed, 'Unexpected token'],
      ['slow', RowState.Loading, undefined]
    ]);
    expect(nodes[0].children).toHaveLength(1);
  });

  it('treats a frame that was never asked about as still reading', () => {
    const [frame] = boardNodes({ id: BOARD, items: POST }, {}, null, describeItem);

    expect(frame.state).toBe(RowState.Loading);
  });

  it('replaces the file tree with the live one for the same elements without moving a row', () => {
    const file = [row('Stack', FILE, 3, 5, [row('Headline', FILE, 4, 7), row('Support', FILE, 5, 7)])];
    const live = [row('Row', FILE, 3, 5, [row('Headline', FILE, 4, 7), row('Support', FILE, 5, 7)])];

    const [before] = boardNodes({ id: BOARD, items: POST }, { post: ready(file) }, null, describeItem);
    const [after] = boardNodes({ id: BOARD, items: POST }, { post: ready(file) }, { item: 'post', rows: live }, describeItem);

    expect(keys(after.children)).toEqual(keys(before.children));
    expect(after.children[0].name).toBe('Row');
  });

  it('shows the live elements the file did not predict, and drops the ones the page does not render', () => {
    const file = [row('Stack', FILE, 3, 5, [row('Hidden', FILE, 9, 9)])];
    const live = [row('Stack', FILE, 3, 5, [row('Looped', FILE, 6, 7)])];

    const [frame] = boardNodes({ id: BOARD, items: POST }, { post: ready(file) }, { item: 'post', rows: live }, describeItem);

    expect(frame.children[0].children.map((node) => node.name)).toEqual(['Looped']);
  });

  it('keeps the file tree for a frame whose live tree is still empty', () => {
    const file = [row('Stack', FILE, 3, 5)];

    const [frame] = boardNodes({ id: BOARD, items: POST }, { post: ready(file) }, { item: 'post', rows: [] }, describeItem);

    expect(frame.children.map((node) => node.name)).toEqual(['Stack']);
  });

  it('applies the live tree to its own frame only', () => {
    const items = [item('one', ItemKind.Frame, 'one.tsx'), item('two', ItemKind.Frame, 'two.tsx')];
    const trees = { one: ready([row('One', `.feega/boards/${BOARD}/one.tsx`, 2, 3)]), two: ready([row('Two', `.feega/boards/${BOARD}/two.tsx`, 2, 3)]) };

    const nodes = boardNodes({ id: BOARD, items }, trees, { item: 'one', rows: [row('Live', `.feega/boards/${BOARD}/one.tsx`, 2, 3)] }, describeItem);

    expect(nodes.map((node) => node.children[0].name)).toEqual(['Two', 'Live']);
  });
});

describe('live rows of a frame', () => {
  const page = (...children: LayerNode[]): LayerNode[] => [row('html', '(html)', 0, 0, [{ ...row('Head', '(head)', 0, 0), source: null }, row('body', '(page)', 0, 0, children)])];

  it('drops the html and body wrappers and the head group', () => {
    const rows = frameRowsOf(page(row('Stack', FILE, 3, 5)), FILE);

    expect(rows?.map((node) => node.name)).toEqual(['Stack']);
  });

  it('ignores a tree that belongs to another frame', () => {
    expect(frameRowsOf(page(row('Stack', `.feega/boards/${BOARD}/other.tsx`, 3, 5)), FILE)).toBeNull();
  });

  it('reads an unwrapped tree', () => {
    expect(frameRowsOf([row('Stack', FILE, 3, 5)], FILE)).toHaveLength(1);
  });

  it('has nothing to show for an empty page', () => {
    expect(frameRowsOf(page(), FILE)).toBeNull();
  });
});

describe('reading a frame file', () => {
  const rows = [row('Stack', FILE, 3, 5)];

  it('keeps the very same tree when the file did not change', () => {
    const first = settled({ ok: true, tree: { ok: true, rows, stamp: 'a' }, stamp: 'a' }, LOADING);
    const again = settled({ ok: true, tree: { ok: true, rows, stamp: 'a' }, stamp: 'a' }, first);

    expect(again).toBe(first);
    expect(first.load).toBe(Load.Ready);
  });

  it('takes the new rows when the file changed', () => {
    const first = settled({ ok: true, tree: { ok: true, rows, stamp: 'a' }, stamp: 'a' }, LOADING);
    const next = settled({ ok: true, tree: { ok: true, rows: [], stamp: 'b' }, stamp: 'b' }, first);

    expect(next).toMatchObject({ load: Load.Ready, rows: [], stamp: 'b' });
  });

  it('fails with the reason and keeps the last good rows when the file breaks', () => {
    const first = settled({ ok: true, tree: { ok: true, rows, stamp: 'a' }, stamp: 'a' }, LOADING);
    const broken = settled({ ok: true, tree: { ok: false, reason: 'Unexpected token', stamp: 'b' }, stamp: 'b' }, first);

    expect(broken).toMatchObject({ load: Load.Failed, reason: 'Unexpected token', rows });
  });

  it('fails with the reason of a refused ask', () => {
    expect(settled({ ok: false, reason: 'This item does not exist' }, LOADING)).toMatchObject({ load: Load.Failed, reason: 'This item does not exist' });
  });
});

describe('component items in the tree', () => {
  const content = JSON.stringify({ file: 'src/Button.tsx', export: 'Button', variants: [{ name: 'Primary', props: {} }, { name: 'Ghost', props: {} }] });
  const button: Item = { ...item('button', ItemKind.Component, 'button.json'), content };
  const BOARD_FILE = `.feega/boards/${BOARD}/button.json`;
  const element = row('Button', 'src/Button.tsx', 3, 10, [row('Label', 'src/Button.tsx', 4, 12)]);

  it('shows the variants under the component and the elements under each variant', () => {
    const [node] = boardNodes({ id: BOARD, items: [button] }, { button: ready([element]) }, null, describeItem);

    expect(node.children.map((one) => one.name)).toEqual(['Primary', 'Ghost']);
    expect(node.children.map((one) => one.children.map((child) => child.name))).toEqual([['Button'], ['Button']]);
  });

  it('shows the variants as soon as the board opens, before the source has been read', () => {
    const [node] = boardNodes({ id: BOARD, items: [button] }, {}, null, describeItem);

    expect(node.children.map((one) => one.name)).toEqual(['Primary', 'Ghost']);
  });

  it('gives each variant a row of its own in the board file', () => {
    const [node] = boardNodes({ id: BOARD, items: [button] }, {}, null, describeItem);

    expect(node.source).toEqual({ file: BOARD_FILE, line: 1, col: 1 });
    expect(node.children.map((one) => one.source)).toEqual([{ file: BOARD_FILE, line: 2, col: 1 }, { file: BOARD_FILE, line: 3, col: 1 }]);
  });

  it('tells which variant a row stands for, and none for the component row', () => {
    const items = [button];

    expect(variantOfSource(BOARD, items, { file: BOARD_FILE, line: 3, col: 1 })).toEqual({ item: 'button', variant: 1 });
    expect(variantOfSource(BOARD, items, { file: BOARD_FILE, line: 1, col: 1 })).toBeNull();
    expect(variantOfSource(BOARD, items, { file: 'src/Button.tsx', line: 3, col: 10 })).toBeNull();
  });

  it('puts the live root of each variant under its own row when the counts match', () => {
    const live = [{ ...row('Button', 'src/Button.tsx', 3, 10), instance: 0 }, { ...row('Button', 'src/Button.tsx', 3, 10), instance: 1 }];
    const [node] = boardNodes({ id: BOARD, items: [button] }, { button: ready([element]) }, { item: 'button', rows: live }, describeItem);

    expect(node.children.map((one) => one.children.map((child) => child.instance))).toEqual([[0], [1]]);
  });

  it('reads the elements from the app file of the component, not from the board file', () => {
    expect(innerFileOf(BOARD, button)).toBe('src/Button.tsx');
    expect(innerFileOf(BOARD, item('post', ItemKind.Frame))).toBe(FILE);
  });

  it('finds the live rows through the wrappers the page puts around each variant', () => {
    const wrapped = { ...row('div', '(html)', 1, 1), source: null, children: [{ ...row('div', '(html)', 1, 1), source: null, children: [row('Button', 'src/Button.tsx', 3, 10), row('Button', 'src/Button.tsx', 3, 10)] }] };

    expect(componentRowsOf([wrapped], 'src/Button.tsx')?.map((one) => one.name)).toEqual(['Button', 'Button']);
    expect(componentRowsOf([wrapped], 'src/Other.tsx')).toBeNull();
  });
});


describe('answered', () => {
  it('retries a view that does not answer the first time', async () => {
    const replies = [null, null, ['row']];
    const ask = async () => replies.shift() ?? null;

    expect(await answered(ask, 3)).toEqual(['row']);
  });

  it('stops after the attempts it was given', async () => {
    let calls = 0;
    const ask = async () => (calls++, null);

    expect(await answered(ask, 3)).toBeNull();
    expect(calls).toBe(3);
  });
});

describe('unanswered', () => {
  it('shows a calm loading row for a page that has not answered yet', () => {
    const next = unanswered(undefined);

    expect(next.load).toBe(Load.Loading);
    expect(boardNodes({ id: BOARD, items: POST }, { post: next }, null, describeItem)[0].state).toBe(RowState.Loading);
  });

  it('keeps the rows it already had', () => {
    const rows = [row('h1', FILE, 3, 5)];

    expect(unanswered(ready(rows)).rows).toBe(rows);
  });

  it('turns red only after the page stayed silent several times', () => {
    let tree: ItemTree | undefined;
    const loads: Load[] = [];
    for (let miss = 0; miss < 3; miss++) {
      tree = unanswered(tree);
      loads.push(tree.load);
    }

    expect(loads).toEqual([Load.Loading, Load.Loading, Load.Failed]);
  });
});
