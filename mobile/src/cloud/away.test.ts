import { describe, expect, it } from 'vitest';
import { AWAY_MS, Reachable, Search, reachableOf } from './away';

describe('whether a chat without a project goes to the Cloud space', () => {
  it('goes there at once with no computer', () => {
    expect(reachableOf([], Search.Done, 0)).toBe(Reachable.Nothing);
  });

  it('does not wait long for a computer that is still being looked for', () => {
    expect(reachableOf([], Search.Running, 0)).toBe(Reachable.Unsure);
    expect(reachableOf([], Search.Running, AWAY_MS)).toBe(Reachable.Nothing);
  });

  it('stays on a computer that answers', () => {
    expect(reachableOf([{ online: false }, { online: true }], Search.Done, AWAY_MS)).toBe(Reachable.Computer);
  });

  it('waits a moment before giving up on a computer that is off', () => {
    expect(reachableOf([{ online: false }], Search.Done, AWAY_MS - 1)).toBe(Reachable.Unsure);
    expect(reachableOf([{ online: false }], Search.Done, AWAY_MS)).toBe(Reachable.Nothing);
  });
});
