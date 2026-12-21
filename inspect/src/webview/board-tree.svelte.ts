import { Inner, KINDS } from '../../../packages/boards/src/kinds';
import type { Board } from '../../../packages/boards/src/model';
import { readFrameTree } from './boards-state.svelte';
import { LOADING, itemSource, settled, type ItemTree } from './board-tree';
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
  Object.keys(mine).forEach((id) => wanted.some((item) => item.id === id) || delete mine[id]);

  await Promise.all(wanted.map((item) => load(board, item, mine, open)));
}
