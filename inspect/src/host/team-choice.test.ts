import { describe, expect, it } from 'vitest';
import { Team } from '../agents/agent-def';
import { teamOf } from './team-choice';

const choose = (known: boolean, saved?: Team) => {
  let stored = saved;

  return { first: () => teamOf({ load: () => stored, save: (team) => (stored = team), known: () => known }) };
};

describe('the agents of a project', () => {
  it('starts with one agent in a project new to Feega, and keeps it that way', () => {
    expect(choose(false).first()).toBe(Team.Solo);
    expect(choose(true, Team.Solo).first()).toBe(Team.Solo);
  });

  it('leaves the agents of a project already opened as they are', () => {
    expect(choose(true).first()).toBe(Team.Classic);
  });
});
