import { describe, expect, it } from 'vitest';
import { Goal, SURPRISE } from '../welcome/welcome';
import { choiceAt } from './welcome-choices';

describe('the first choices', () => {
  it('are picked with the numbers they show', () => {
    const goals = [Goal.Interface, Goal.Boards];

    expect(['1', '2', '3', '4', 'a', 'Enter'].map((key) => choiceAt(key, goals))).toEqual([SURPRISE, Goal.Interface, Goal.Boards, null, null, null]);
  });
});
