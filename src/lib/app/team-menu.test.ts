import { describe, expect, it } from 'vitest';
import { teamMenu, TeamMenuKind } from '$lib/app/team-menu';

const ONE = [{ id: 'o1', name: 'Analytical' }];
const TWO = [...ONE, { id: 'o2', name: 'Babbage Co' }];

describe('team menu', () => {
  it('lists the only team, a separator, New team and Team settings', () => {
    expect(teamMenu(ONE, 'o1')).toEqual([
      { kind: TeamMenuKind.Team, id: 'o1', name: 'Analytical', current: true },
      { kind: TeamMenuKind.Separator },
      { kind: TeamMenuKind.New },
      { kind: TeamMenuKind.Settings, href: '/app/team' }
    ]);
  });

  it('checks only the current team among several', () => {
    const teams = teamMenu(TWO, 'o2').filter((entry) => entry.kind === TeamMenuKind.Team);

    expect(teams).toEqual([
      { kind: TeamMenuKind.Team, id: 'o1', name: 'Analytical', current: false },
      { kind: TeamMenuKind.Team, id: 'o2', name: 'Babbage Co', current: true }
    ]);
  });
});
