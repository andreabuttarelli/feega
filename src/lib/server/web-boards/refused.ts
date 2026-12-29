import type { BoardsRefusal } from '$lib/web-boards/types';

export class BoardsRefused extends Error {
  constructor(readonly refusal: BoardsRefusal) {
    super(refusal);
  }
}
