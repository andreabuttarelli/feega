import { describe, expect, it } from 'vitest';
import { Goal, SURPRISE } from '../welcome/welcome';
import { choiceAt, coloursIn } from './welcome-choices';

describe('the first choices', () => {
  it('are picked with the numbers they show', () => {
    const goals = [Goal.Interface, Goal.Boards];

    expect(['1', '2', '3', '4', 'a', 'Enter'].map((key) => choiceAt(key, goals))).toEqual([SURPRISE, Goal.Interface, Goal.Boards, null, null, null]);
  });

  it('take the brand colour of the project by its name', () => {
    expect(coloursIn(['--paper #ffffff', '--brand #d9480f', '--shadow 0 1px 2px'])).toEqual({ accent: '#d9480f', all: ['#ffffff', '#d9480f'] });
    expect(coloursIn([])).toEqual({ accent: '', all: [] });
  });
});
