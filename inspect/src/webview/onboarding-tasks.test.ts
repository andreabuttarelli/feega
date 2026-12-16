import { describe, expect, it } from 'vitest';
import { DEFAULT_AGENTS } from '../agents/agent-def';
import { MESSAGE_TOOL } from '../agents/team-roster';
import { TASKS, taskTextOf } from './onboarding-tasks';

describe('the first tasks of the team', () => {
  it('start every default agent', () => {
    expect(TASKS.map((task) => task.slug)).toEqual(DEFAULT_AGENTS.map((agent) => agent.slug));
  });

  it('make collaboration mandatory for each agent', () => {
    for (const { slug } of TASKS) {
      const text = taskTextOf(slug);

      expect(text).toContain(MESSAGE_TOOL);
      expect(text).toMatch(/split the work by role/i);
      expect(text).toMatch(/never edit a file a teammate/i);
      expect(text).toMatch(/hand.?off/i);
    }
  });

  it('name each agent role in its own part', () => {
    expect(taskTextOf('seo-geo')).toMatch(/meta/i);
    expect(taskTextOf('growth')).toMatch(/analytics/i);
  });

  it('say where the tour points', () => {
    expect(TASKS.every((task) => task.tip.length > 0)).toBe(true);
  });
});
