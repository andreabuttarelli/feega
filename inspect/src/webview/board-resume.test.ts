import { describe, expect, it } from 'vitest';
import { emptyBoardsAt, forgetBoards, parseBoardsAt, withOpen, withView } from './board-resume';

describe('coming back to the board you left', () => {
  it('starts with no board open and no camera', () => {
    expect(emptyBoardsAt()).toEqual({ open: null, views: {} });
  });

  it('keeps the camera of each board separately', () => {
    const at = withView(withView(emptyBoardsAt(), 'a', { scale: 0.5, x: 10, y: 20 }), 'b', { scale: 2, x: 0, y: 0 });

    expect(at.views).toEqual({ a: { scale: 0.5, x: 10, y: 20 }, b: { scale: 2, x: 0, y: 0 } });
  });

  it('remembers the board that is open', () => {
    expect(withOpen(emptyBoardsAt(), 'a').open).toBe('a');
    expect(withOpen(withOpen(emptyBoardsAt(), 'a'), null).open).toBeNull();
  });

  it('forgets boards that no longer exist', () => {
    const at = withOpen(withView(withView(emptyBoardsAt(), 'a', { scale: 1, x: 0, y: 0 }), 'b', { scale: 1, x: 1, y: 1 }), 'a');

    expect(forgetBoards(at, ['b'])).toEqual({ open: null, views: { b: { scale: 1, x: 1, y: 1 } } });
  });

  it('reads what was saved', () => {
    const at = withOpen(withView(emptyBoardsAt(), 'a', { scale: 0.5, x: 3, y: 4 }), 'a');

    expect(parseBoardsAt(JSON.parse(JSON.stringify(at)))).toEqual(at);
  });

  it('ignores anything that is not a board position', () => {
    expect(parseBoardsAt(undefined)).toEqual(emptyBoardsAt());
    expect(parseBoardsAt({ open: 4, views: { a: { scale: 'x', x: 0, y: 0 }, b: { scale: 0, x: 0, y: 0 }, c: { scale: 1, x: 2, y: 3 } } })).toEqual({ open: null, views: { c: { scale: 1, x: 2, y: 3 } } });
  });
});
