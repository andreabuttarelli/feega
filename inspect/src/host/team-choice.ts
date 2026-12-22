import { Team } from '../agents/agent-def';

export type TeamChoice = { load: () => Team | undefined; save: (team: Team) => unknown; known: () => boolean };

export function teamOf({ load, save, known }: TeamChoice): Team {
  const chosen = load();
  if (chosen) {
    return chosen;
  }
  const team = known() ? Team.Classic : Team.Solo;
  save(team);

  return team;
}
