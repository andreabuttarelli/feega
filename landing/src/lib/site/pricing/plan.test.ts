import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PLAN, TEAM_LINES, FREE_LINES, freeAnswer, priceLabel } from './plan';
import { TEAM_URL } from '../links';

describe('the Pro price', () => {
  it('is 15 euros per editor a month', () => {
    expect(PLAN.name).toBe('Pro');
    expect(priceLabel(PLAN)).toBe('€15');
    expect(PLAN.per).toBe('editor');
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
    expect(freeAnswer()).toMatch(/Live links, comments and real-time collaboration need Pro/);
    expect(freeAnswer()).toMatch(/Viewers are free/);
  });
  it('shows no notes under the price cards', () => {
    const grid = readFileSync('src/lib/site/pricing/PriceGrid.svelte', 'utf8');
    expect(grid).not.toContain('class="start"');
  });
});
