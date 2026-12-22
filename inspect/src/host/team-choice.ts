import { Team } from '../agents/agent-def';

export type TeamChoice = { saved: Team | undefined; known: () => boolean };

export const teamOf = ({ saved, known }: TeamChoice): Team => saved ?? (known() ? Team.Classic : Team.Solo);
