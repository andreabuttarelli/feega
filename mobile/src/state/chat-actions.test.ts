import { describe, expect, it } from 'vitest';
import { Step, back, begin, chosen, deleting } from './chat-actions';

describe('what the chats list asks before it acts', () => {
  it('starts with nothing open', () => {
    expect(begin().step).toBe(Step.None);
  });

  it('opens the menu for one chat on long press', () => {
    expect(chosen('c1')).toEqual({ step: Step.Menu, chat: 'c1' });
  });

  it('goes to rename from the menu', () => {
    expect(chosen('c1', Step.Rename).step).toBe(Step.Rename);
  });

  it('deletes only from the confirmation step', () => {
    expect(deleting(chosen('c1'))).toBeNull();
    expect(deleting(begin())).toBeNull();
    expect(deleting(chosen('c1', Step.Delete))).toBe('c1');
  });

  it('closes everything on back', () => {
    expect(back().step).toBe(Step.None);
  });
});
