import type { BoardsRefusal } from '$lib/web-boards/types';

export class BoardsRefused extends Error {
  constructor(
    readonly refusal: BoardsRefusal,
    readonly item: string | null = null
  ) {
    super(refusal);
  }
}
