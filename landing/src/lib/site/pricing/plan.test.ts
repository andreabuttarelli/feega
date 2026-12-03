import { describe, expect, it } from 'vitest';
import { PLAN, TEAM_LINES, FREE_FOR, FREE_LINES, annualLine, earlyLine, freeAnswer, priceLabel } from './plan';
import { TEAM_URL } from '../links';
import { FAQ } from '../home';
import { llmsTxt } from '../llms';

describe('the Team price', () => {
  it('is 15 euros per editor a month', () => {
    expect(PLAN.name).toBe('Team');
    expect(priceLabel(PLAN)).toBe('€15');
    expect(PLAN.per).toBe('editor');
  });

  it('bills 12 euros a month, 144 a year, from the 2nd editor, viewers free', () => {
    expect(annualLine(PLAN)).toBe(
      'or €12 a month billed annually, €144 a year. Starts from the 2nd editor and you pay for every editor. Viewers are free and unlimited.'
    );
  });

  it('offers early users 40% off forever with code EARLY', () => {
    expect(earlyLine()).toBe('Early users: code EARLY, 40% off forever, €9 per editor a month, until 3 March 2027.');
  });

  it('starts a team in the app', () => {
    expect(TEAM_URL).toBe('https://oh.feega.app/app/team');
  });
});

describe('browser editing is not promised yet', () => {
  it('no pricing, faq or llms copy sells editing in the browser with Feega Cloud', () => {
    const copy = [FREE_LINES.join(' '), freeAnswer(), FREE_FOR, FAQ.find((f) => f.q === 'What is Feega Cloud?')?.a, llmsTxt()].join(' ');

    expect(copy).not.toMatch(/edit(ing)? in the browser/i);
  });
});

describe('the plans', () => {
  it('free includes Cloud for one editor with live links and comments', () => {
    expect(FREE_LINES.join(' ')).not.toMatch(/browser/i);
    expect(FREE_LINES.join(' ')).toMatch(/live links/);
    expect(FREE_LINES.join(' ')).toMatch(/Comments/);
  });

  it('team lists what it adds', () => {
    expect(TEAM_LINES).toContain('Collaborators-only links');
    expect(TEAM_LINES).toContain('Team members and roles');
    expect(TEAM_LINES).toContain('GitHub sync');
  });

  it('the free answer no longer says coming soon', () => {
    expect(freeAnswer()).not.toMatch(/coming soon/i);
    expect(freeAnswer()).toMatch(/Cloud/);
  });
});
