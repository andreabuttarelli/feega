import type { Board, Item } from '../../../packages/boards/src/model';

export const BOARD_CONTEXT_HEAD = 'Board: ';

const lineOf = (item: Item, nameOf: (item: Item) => string): string => `- ${item.id} (${item.kind}) "${nameOf(item)}" at ${item.x},${item.y} size ${item.w}x${item.h}`;

export function boardContextOf(board: Board, selected: string[], nameOf: (item: Item) => string): string {
  const chosen = board.items.filter((item) => selected.includes(item.id));
  const head = `${BOARD_CONTEXT_HEAD}${board.title} (${board.id})`;
  if (chosen.length === 0) {
    return `${head}\nselected: none (${board.items.length} items on the board)`;
  }

  return [head, 'selected:', ...chosen.map((item) => lineOf(item, nameOf))].join('\n');
}
