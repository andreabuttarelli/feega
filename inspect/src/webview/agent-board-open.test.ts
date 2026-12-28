import { describe, expect, it } from 'vitest';
import { BoardOpening, boardOpeningOf } from './agent-board-open';

const base = { force: false, following: false, seen: false, busy: false };

describe('when an agent shows a board', () => {
  it('opens it for a forced show even when the person does not follow the agent', () => {
    expect(boardOpeningOf({ ...base, force: true })).toBe(BoardOpening.Switch);
  });

  it('keeps the view while the person is typing or editing: the tab opens, nothing switches', () => {
    expect(boardOpeningOf({ ...base, force: true, busy: true })).toBe(BoardOpening.TabOnly);
  });

  it('does nothing when it is already seen, or when no one asked for it', () => {
    expect(boardOpeningOf({ ...base, force: true, seen: true })).toBe(BoardOpening.Nothing);
    expect(boardOpeningOf(base)).toBe(BoardOpening.Nothing);
  });

  it('follows the agent as before', () => {
    expect(boardOpeningOf({ ...base, following: true })).toBe(BoardOpening.Switch);
  });
});
