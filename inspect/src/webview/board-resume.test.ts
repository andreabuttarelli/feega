import { expect, it } from 'vitest';
import { BoardRestore, boardsAfterRestore, firstRestore, parseBoardsAt } from './board-resume';

it('keeps the open board on a same-project refresh after the user moved', () => {
  const current = { open: 'home-ideas', views: { 'home-ideas': { scale: 0.5, x: 10, y: 20 } } };
  const saved = parseBoardsAt({ open: null, views: {} });

  expect(boardsAfterRestore(saved, current, BoardRestore.Keep)).toEqual(current);
  expect(boardsAfterRestore(saved, current, BoardRestore.Replace)).toEqual(saved);
});

it('the first saved prefs do not close a board opened before the app answered', () => {
  const view = { scale: 1, x: 0, y: 0 };
  const saved = { open: null, views: { old: view } };
  const current = { open: 'demo', views: {} };

  expect(boardsAfterRestore(saved, current, firstRestore('', current.open)!)).toEqual({ open: 'demo', views: { old: view } });
  expect(firstRestore('', null)).toBeNull();
  expect(firstRestore('app', 'demo')).toBeNull();
});
