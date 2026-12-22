import { describe, expect, it } from 'vitest';
import { Team } from '../agents/agent-def';
import { teamOf } from './team-choice';

describe('the agents of a project', () => {
  it('starts with one agent in a project new to Feega, and keeps it that way', () => {
    expect(teamOf({ saved: undefined, known: () => false })).toBe(Team.Solo);
    expect(teamOf({ saved: Team.Solo, known: () => true })).toBe(Team.Solo);
  });

  it('leaves the agents of a project already opened as they are', () => {
    expect(teamOf({ saved: undefined, known: () => true })).toBe(Team.Classic);
  });
});
