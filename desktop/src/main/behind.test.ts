import { describe, expect, it } from 'vitest';
import { IDLE_CLOSE_MS, idleWatch, roomFor } from './behind';

describe('closing a project opened behind', () => {
  it('waits for ten quiet minutes in a row', () => {
    const due = idleWatch();

    expect(due(0, [{ id: 'a', quiet: true }])).toEqual([]);
    expect(due(IDLE_CLOSE_MS - 1, [{ id: 'a', quiet: true }])).toEqual([]);
    expect(due(IDLE_CLOSE_MS, [{ id: 'a', quiet: true }])).toEqual(['a']);
  });

  it('starts over after a run or a connection', () => {
    const due = idleWatch();

    due(0, [{ id: 'a', quiet: true }]);
    due(IDLE_CLOSE_MS - 1, [{ id: 'a', quiet: false }]);

    expect(due(IDLE_CLOSE_MS, [{ id: 'a', quiet: true }])).toEqual([]);
  });

  it('forgets a tab that is no longer behind', () => {
    const due = idleWatch();

    due(0, [{ id: 'a', quiet: true }]);
    due(1, []);

    expect(due(IDLE_CLOSE_MS, [{ id: 'a', quiet: true }])).toEqual([]);
  });
});

describe('room for another project behind', () => {
  const open = (...used: number[]) => used.map((each, at) => ({ id: `t${at}`, quiet: true, used: each }));

  it('takes a third, and closes the least used idle one for a fourth', () => {
    expect(roomFor(open(1, 2), 60_000)).toEqual([]);
    expect(roomFor(open(3, 1, 2), 60_000)).toEqual(['t1']);
  });

  it('waits while all work, or were only just opened', () => {
    expect(roomFor(open(1, 2, 3).map((each) => ({ ...each, quiet: false })), 60_000)).toBeNull();
    expect(roomFor(open(59_000, 59_500, 59_900), 60_000)).toBeNull();
  });
});
