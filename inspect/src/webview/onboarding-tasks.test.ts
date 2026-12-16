import { describe, expect, it } from 'vitest';
import { DEFAULT_AGENTS } from '../agents/agent-def';
import { MESSAGE_TOOL } from '../agents/team-roster';
import { TITLES, WHY } from './onboarding-colleagues';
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

  it('tell each agent its title', () => {
    for (const { slug } of TASKS) {
      expect(taskTextOf(slug)).toContain(`You are the ${TITLES[slug]}.`);
    }
  });

  it('has Growth connect the analytics apps Composio lists, and say so first', () => {
    const growth = TASKS.find((task) => task.slug === 'growth')!;

    expect(growth.connect).toEqual([{ label: 'Google Analytics', toolkit: 'googleanalytics' }, { label: 'PostHog', toolkit: 'posthog' }]);
    expect(taskTextOf('growth')).toMatch(/first move: in one or two lines.*ask the user.*connect/i);
    expect(taskTextOf('growth')).toMatch(/other tools/i);
  });

  it('has SEO & GEO ask for Search Console and other tools, without an action it cannot back', () => {
    expect(taskTextOf('seo-geo')).toMatch(/Search Console/);
    expect(taskTextOf('seo-geo')).toMatch(/other tools/i);
    expect(TASKS.find((task) => task.slug === 'seo-geo')!.connect).toEqual([]);
  });

  it('has Growth and SEO & GEO say why they need the app, in one or two lines, before asking', () => {
    for (const slug of ['growth', 'seo-geo']) {
      expect(taskTextOf(slug)).toContain(WHY[slug]);
      expect(taskTextOf(slug)).toMatch(/one or two lines.*why/i);
    }
    expect(WHY['seo-geo']).toMatch(/searches show your site/);
  });
});
