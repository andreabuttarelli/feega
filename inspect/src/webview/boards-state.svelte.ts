import { BOARDS, type Board } from './boards-mock';
import type { Pick } from '../messages';

const NEW_BOARD_TITLE = 'Untitled board';

export const boards = $state({ list: [...BOARDS] as Board[], open: null as string | null, item: null as string | null, tick: 0, pick: null as Pick | null, pickTick: 0 });

export function openBoard(id: string | null, item: string | null = null) {
  boards.open = id;
  boards.item = item;
  boards.tick++;
}

export function newBoard() {
  const id = `board-${boards.list.length + 1}`;
  boards.list = [...boards.list, { id, title: NEW_BOARD_TITLE, width: 1200, height: 700, items: [] }];
  openBoard(id);
}

export function pickOnBoard(pick: Pick | null) {
  boards.pick = pick;
  boards.pickTick++;
}

export const linkNav = $state({ data: null as { kind: string; id: string } | null, tick: 0 });

export function openData(kind: string, id: string) {
  linkNav.data = { kind, id };
  linkNav.tick++;
}
