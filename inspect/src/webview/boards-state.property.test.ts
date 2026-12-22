import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Ask, Reply } from '../../../packages/boards/src/files';
import { ItemKind, type Board, type Item } from '../../../packages/boards/src/model';
import { ToHost } from '../messages';

const RUNS = 150;
const STEPS = 14;
const IDS = ['a', 'b', 'c'];

const item = (id: string): Item => ({ id, kind: ItemKind.Text, x: 0, y: 0, w: 100, h: 100, author: null, source: `${id}.md`, content: id });

function seeded(seed: number) {
  let state = seed;

  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;

    return state / 4294967296;
  };
}

function host(disk: Board, random: () => number) {
  const apply = (ask: Ask): Reply => {
    if (ask.op === 'list') {
      return { ok: true, boards: [structuredClone(disk)] };
    }
    if (ask.op === 'place') {
      ask.boxes.forEach(({ id, ...box }) => Object.assign(disk.items.find((one) => one.id === id) ?? {}, box));
    }
    if (ask.op === 'remove') {
      disk.items = disk.items.filter((one) => !ask.ids.includes(one.id));
    }

    return { ok: true };
  };

  const lastAt = { process: 0, reply: 0 };
  const inOrder = (channel: 'process' | 'reply') => {
    lastAt[channel] = Math.max(Date.now() + Math.floor(random() * 900), lastAt[channel] + 1);

    return lastAt[channel] - Date.now();
  };

  return (heard: (id: number, reply: Reply) => void) => (message: { kind: unknown; id?: number; ask?: Ask }) => {
    if (message.kind !== ToHost.Boards) {
      return;
    }
    setTimeout(() => {
      const answer = apply(message.ask!);
      setTimeout(() => heard(message.id!, answer), inOrder('reply'));
    }, inOrder('process'));
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('random gestures, delays and foreign changes', () => {
  it('the final state is the last action of the person for each field', async () => {
    for (let run = 0; run < RUNS; run++) {
      const random = seeded(run + 1);
      vi.resetModules();
      const mod = await import('./boards-state.svelte');
      const disk: Board = { id: 'b', title: 'B', items: IDS.map(item) };
      mod.connectBoards(host(disk, random)(mod.heardBoards) as never);
      await vi.advanceTimersByTimeAsync(2000);

      const lastX = new Map<string, number>();
      const lastW = new Map<string, number>();
      const removed = new Set<string>();
      const foreignH = new Map<string, number>();
      let counter = 1;

      for (let step = 0; step < STEPS; step++) {
        const id = IDS[Math.floor(random() * IDS.length)];
        const live = mod.boardOf('b')!.items.find((one) => one.id === id);
        const roll = random();
        if (live && !removed.has(id) && roll < 0.3) {
          const x = counter++;
          Object.assign(live, { x });
          mod.place('b', [{ id, x, y: 0, w: live.w, h: live.h }], false);
          lastX.set(id, x);
        } else if (live && !removed.has(id) && roll < 0.55) {
          const w = 10 + counter++;
          mod.place('b', [{ id, x: live.x, y: 0, w, h: live.h }], true);
          lastW.set(id, w);
        } else if (live && !removed.has(id) && roll < 0.62) {
          mod.removeItems('b', [id]);
          removed.add(id);
        } else if (roll < 0.85) {
          const target = disk.items.find((one) => one.id === id);
          if (target && !removed.has(id)) {
            const h = 1000 + counter++;
            target.h = h;
            foreignH.set(id, h);
          }
        } else {
          mod.boardsChanged();
        }
        await vi.advanceTimersByTimeAsync(Math.floor(random() * 400));
      }
      await vi.advanceTimersByTimeAsync(60_000);
      mod.boardsChanged();
      await vi.advanceTimersByTimeAsync(60_000);

      const local = mod.boardOf('b')!.items;
      const label = `run ${run}`;
      expect(local.map((one) => one.id).sort(), label).toEqual(IDS.filter((id) => !removed.has(id)));
      expect(disk.items.map((one) => one.id).sort(), label).toEqual(IDS.filter((id) => !removed.has(id)));
      for (const one of local) {
        const onDisk = disk.items.find((it) => it.id === one.id)!;
        lastX.has(one.id) && expect(one.x, `${label} x ${one.id}`).toBe(lastX.get(one.id));
        lastW.has(one.id) && expect(one.w, `${label} w ${one.id}`).toBe(lastW.get(one.id));
        lastX.has(one.id) && expect(onDisk.x, `${label} disk x ${one.id}`).toBe(lastX.get(one.id));
        lastW.has(one.id) && expect(onDisk.w, `${label} disk w ${one.id}`).toBe(lastW.get(one.id));
        foreignH.has(one.id) && expect(one.h, `${label} h ${one.id}`).toBe(foreignH.get(one.id));
      }
    }
  });
});
