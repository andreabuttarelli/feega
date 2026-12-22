import { Inner, KINDS } from '../../../packages/boards/src/kinds';
import type { Board } from '../../../packages/boards/src/model';
import type { LayerNode } from '../messages';
import { readFrameTree } from './boards-state.svelte';
import { LOADING, itemSource, settled, unwrapped, type ItemTree } from './board-tree';
import { sourceText } from './page-bridge';

export const trees = $state<Record<string, Record<string, ItemTree>>>({});

const OPEN_ON_ARRIVAL = true;

async function load(board: Board, item: Board['items'][number], mine: Record<string, ItemTree>, open: Record<string, boolean>) {
  mine[item.id] ??= LOADING;
  const before = mine[item.id];
  const next = settled(await readFrameTree(board.id, item.id), before);
  next === before || (mine[item.id] = next);
  const key = sourceText(itemSource(board.id, item));
  key in open || (open[key] = OPEN_ON_ARRIVAL);
}

export async function loadTrees(board: Board, open: Record<string, boolean>): Promise<void> {
  trees[board.id] ??= {};
  const mine = trees[board.id];
  const wanted = board.items.filter((item) => KINDS[item.kind].inner === Inner.Source);
  Object.keys(mine).forEach((id) => board.items.some((item) => item.id === id && KINDS[item.kind].inner !== Inner.None) || delete mine[id]);

  await Promise.all(wanted.map((item) => load(board, item, mine, open)));
}

export function setViewTree(board: string, id: string, next: ItemTree) {
  trees[board] ??= {};
  trees[board][id] = { ...next, rows: unwrapped(next.rows) };
}

const holds = (rows: LayerNode[], file: string): boolean => rows.some((row) => row.source?.file === file || holds(row.children, file));

export function viewOwning(board: string, file: string, prefer: string | null): string | null {
  const mine = trees[board] ?? {};
  const own = (id: string) => holds(mine[id]?.rows ?? [], file);

  return prefer && own(prefer) ? prefer : (Object.keys(mine).find(own) ?? null);
}
