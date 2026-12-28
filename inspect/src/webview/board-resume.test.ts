import { expect, it } from 'vitest';
import { BoardRestore, boardsAfterRestore, parseBoardsAt } from './board-resume';

it('keeps the open board on a same-project refresh after the user moved', () => {
  const current = { open: 'home-ideas', views: { 'home-ideas': { scale: 0.5, x: 10, y: 20 } } };
  const saved = parseBoardsAt({ open: null, views: {} });

  expect(boardsAfterRestore(saved, current, BoardRestore.Keep)).toEqual(current);
  expect(boardsAfterRestore(saved, current, BoardRestore.Replace)).toEqual(saved);
});
