import { describe, expect, it } from 'vitest';
import { PLAN, TEAM_LINES, FREE_LINES, annualLine, earlyLine, freeAnswer, priceLabel } from './plan';
import { TEAM_URL } from '../links';

describe('the Team price', () => {
  it('is 15 euros per editor a month', () => {
    expect(PLAN.name).toBe('Team');
    expect(priceLabel(PLAN)).toBe('€15');
    expect(PLAN.per).toBe('editor');
  });

  it('bills 12 euros a month, 144 a year, a seat for every editor, viewers free', () => {
    expect(annualLine(PLAN)).toBe(
      'or €12 a month billed annually, €144 a year. Live share and collaboration need a seat for every editor. Viewers are free and unlimited.'
    );
  });

  it('offers early users 40% off forever with code EARLY', () => {
    expect(earlyLine()).toBe('Early users: code EARLY, 40% off forever, €9 per editor a month, until 3 March 2027.');
  });

  it('starts a team in the app', () => {
    expect(TEAM_URL).toBe('https://oh.feega.app/app/team');
  });
});

describe('the plans', () => {
  it('free includes Cloud in the browser for one editor, without live share', () => {
    expect(FREE_LINES.join(' ')).toMatch(/browser/);
    expect(FREE_LINES).toContain('Feega Cloud in the browser (beta, some apps)');
    expect(FREE_LINES.join(' ')).not.toMatch(/Live links/);
    expect(FREE_LINES.join(' ')).not.toMatch(/Comments/);
  });

  it('team lists what it adds', () => {
    expect(TEAM_LINES).toContain('Live links, anyone with the link, visitors sign in free');
    expect(TEAM_LINES).toContain('Real-time collaboration');
    expect(TEAM_LINES).toContain('Comments');
    expect(TEAM_LINES).toContain('Collaborators-only links');
    expect(TEAM_LINES).toContain('Team members and roles');
    expect(TEAM_LINES).toContain('GitHub sync');
  });

  it('the free answer no longer says coming soon', () => {
    expect(freeAnswer()).not.toMatch(/coming soon/i);
    expect(freeAnswer()).toMatch(/Cloud/);
    expect(freeAnswer()).toMatch(/Live links, comments and real-time collaboration need Team/);
    expect(freeAnswer()).toMatch(/Viewers are free/);
  });
});
