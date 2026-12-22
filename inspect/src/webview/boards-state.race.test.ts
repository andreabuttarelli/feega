import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Ask, Reply } from '../../../packages/boards/src/files';
import { ItemKind, type Board, type Item } from '../../../packages/boards/src/model';
import { ToHost } from '../messages';

const SETTLE_MS = 5000;

const item = (id: string, x = 0): Item => ({ id, kind: ItemKind.Text, x, y: 0, w: 100, h: 100, author: null, source: `${id}.md`, content: id });

type Latency = { process: number; reply: number };

function makeHost(initial: Board[]) {
  const disk: Board[] = structuredClone(initial);
  const state = { latency: (_ask: Ask): Latency => ({ process: 0, reply: 0 }), fail: (_ask: Ask) => false };
  const log: Ask[] = [];
  const find = (board: string) => disk.find((one) => one.id === board)!;

  const apply = (ask: Ask): Reply => {
    if (state.fail(ask)) {
      return { ok: false, reason: 'Disk is busy' };
    }
    if (ask.op === 'list') {
      return { ok: true, boards: structuredClone(disk) };
    }
    if (ask.op === 'place') {
      ask.boxes.forEach(({ id, ...box }) => Object.assign(find(ask.board).items.find((one) => one.id === id)!, box));
    }
    if (ask.op === 'update') {
      const { base: _base, ...patch } = ask.patch;
      Object.assign(find(ask.board).items.find((one) => one.id === ask.id)!, patch);
    }
    if (ask.op === 'remove') {
      find(ask.board).items = find(ask.board).items.filter((one) => !ask.ids.includes(one.id));
    }
    if (ask.op === 'order') {
      const items = find(ask.board).items;
      find(ask.board).items = [...ask.ids.flatMap((id) => items.filter((one) => one.id === id)), ...items.filter((one) => !ask.ids.includes(one.id))];
    }
    if (ask.op === 'add') {
      const made = { ...ask.item, source: `${ask.item.id}.md` } as unknown as Item;
      find(ask.board).items.push(made);

      return { ok: true, item: structuredClone(made) };
    }
    if (ask.op === 'delete') {
      disk.splice(disk.findIndex((one) => one.id === ask.board), 1);
    }

    return { ok: true };
  };

  const send = (heard: (id: number, reply: Reply) => void) => (message: { kind: unknown; id?: number; ask?: Ask }) => {
    if (message.kind !== ToHost.Boards) {
      return;
    }
    const ask = message.ask!;
    const { process, reply } = state.latency(ask);
    log.push(ask);
    setTimeout(() => {
      const answer = apply(ask);
      setTimeout(() => heard(message.id!, answer), reply);
    }, process);
  };

  return { disk, state, log, send };
}

async function setup(initial: Board[]) {
  vi.resetModules();
  const mod = await import('./boards-state.svelte');
  const host = makeHost(initial);
  mod.connectBoards(host.send(mod.heardBoards) as never);
  await vi.advanceTimersByTimeAsync(SETTLE_MS);

  return { ...mod, host };
}

const board = (...items: Item[]): Board => ({ id: 'b', title: 'B', items });

const itemOf = (boards: { list: Board[] }, id: string) => boards.list[0].items.find((one) => one.id === id)!;

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('the person is the truth on a board', () => {
  it('a drag in progress survives a refresh that was asked before it', async () => {
    const s = await setup([board(item('a'))]);
    s.place('b', [{ id: 'a', x: 0, y: 0, w: 50, h: 100 }], true);
    await vi.advanceTimersByTimeAsync(SETTLE_MS);

    Object.assign(itemOf(s.boards, 'a'), { x: 200 });
    s.boardsChanged();
    await vi.advanceTimersByTimeAsync(SETTLE_MS);
    expect(itemOf(s.boards, 'a').x).toBe(200);

    s.place('b', [{ id: 'a', x: 200, y: 0, w: 50, h: 100 }], false);
    await vi.advanceTimersByTimeAsync(SETTLE_MS);
    expect(itemOf(s.boards, 'a').x).toBe(200);
    expect(s.host.disk[0].items[0].x).toBe(200);
  });

  it('a list answered after a save does not bring back the state from before it', async () => {
    const s = await setup([board(item('a'))]);
    s.host.state.latency = (ask) => (ask.op === 'list' ? { process: 0, reply: 1000 } : { process: 300, reply: 10 });

    s.place('b', [{ id: 'a', x: 90, y: 0, w: 100, h: 100 }], true);
    await vi.advanceTimersByTimeAsync(260);
    s.boardsChanged();
    await vi.advanceTimersByTimeAsync(SETTLE_MS);

    expect(itemOf(s.boards, 'a').x).toBe(90);
    expect(s.host.disk[0].items[0].x).toBe(90);
  });

  it('one stale item does not take the others with it', async () => {
    const s = await setup([board(item('a'), item('c'))]);
    Object.assign(itemOf(s.boards, 'a'), { x: 70 });
    s.host.disk[0].items[1].x = 500;

    s.boardsChanged();
    await vi.advanceTimersByTimeAsync(SETTLE_MS);

    expect(itemOf(s.boards, 'a').x).toBe(70);
    expect(itemOf(s.boards, 'c').x).toBe(500);
  });

  it('a change made elsewhere to another field of the same item arrives', async () => {
    const s = await setup([board(item('a'))]);
    Object.assign(itemOf(s.boards, 'a'), { x: 70 });
    s.host.disk[0].items[0].w = 333;

    s.boardsChanged();
    await vi.advanceTimersByTimeAsync(SETTLE_MS);

    expect(itemOf(s.boards, 'a')).toMatchObject({ x: 70, w: 333 });
  });

  it('an item deleted by the person does not come back from a late list', async () => {
    const s = await setup([board(item('a'), item('c'))]);
    s.host.state.latency = (ask) => (ask.op === 'remove' ? { process: 800, reply: 10 } : { process: 0, reply: 0 });

    s.removeItems('b', ['a']);
    s.boardsChanged();
    await vi.advanceTimersByTimeAsync(SETTLE_MS);

    expect(s.boards.list[0].items.map((one) => one.id)).toEqual(['c']);
    expect(s.host.disk[0].items.map((one) => one.id)).toEqual(['c']);
  });

  it('an item added by the person stays while the add is in flight', async () => {
    const s = await setup([board(item('a'))]);
    s.host.state.latency = (ask) => (ask.op === 'add' ? { process: 800, reply: 10 } : { process: 0, reply: 0 });

    const id = s.addItem('b', { kind: ItemKind.Text, content: 'hi' })!;
    s.boardsChanged();
    await vi.advanceTimersByTimeAsync(SETTLE_MS);

    expect(s.boards.list[0].items.map((one) => one.id)).toContain(id);
  });

  it('a failed save keeps the local state, says so and is tried again', async () => {
    const s = await setup([board(item('a'))]);
    let failures = 1;
    s.host.state.fail = (ask) => ask.op === 'place' && failures-- > 0;

    s.place('b', [{ id: 'a', x: 40, y: 0, w: 100, h: 100 }], true);
    await vi.advanceTimersByTimeAsync(400);
    expect(s.boards.unsaved).toBe(true);
    s.boardsChanged();
    await vi.advanceTimersByTimeAsync(300);
    expect(itemOf(s.boards, 'a').x).toBe(40);

    await vi.advanceTimersByTimeAsync(SETTLE_MS);
    expect(s.host.disk[0].items[0].x).toBe(40);
    expect(s.boards.unsaved).toBe(false);
  });

  it('an item held by a gesture is the same object after an arrival', async () => {
    const s = await setup([board(item('a'))]);
    const held = itemOf(s.boards, 'a');
    s.host.disk[0].items[0].w = 333;

    s.boardsChanged();
    await vi.advanceTimersByTimeAsync(SETTLE_MS);

    expect(itemOf(s.boards, 'a')).toBe(held);
    expect(held.w).toBe(333);
  });

  it('an arrival does not touch the undo history', async () => {
    const s = await setup([board(item('a'))]);
    s.place('b', [{ id: 'a', x: 40, y: 0, w: 100, h: 100 }], true);
    await vi.advanceTimersByTimeAsync(SETTLE_MS);
    s.host.disk[0].items.push(item('z', 900));
    s.boardsChanged();
    await vi.advanceTimersByTimeAsync(SETTLE_MS);

    s.undo('b');
    expect(itemOf(s.boards, 'a').x).toBe(0);
    expect(s.boards.list[0].items.map((one) => one.id)).toContain('z');
  });
});
