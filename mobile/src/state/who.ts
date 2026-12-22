import type { Roster, Thread } from '../transport/types';

export type Who = { name: string; seed: string };

const MODE_FALLBACK = 'Agent';

export const modeTitle = (agent: string): string => `${agent || MODE_FALLBACK} mode`;

export const whoOf = (thread: Pick<Thread, 'agent' | 'slug'>, roster: Roster): Who => {
  const member = roster.team.find((agent) => agent.slug === thread.slug);

  return member ? { name: member.name, seed: member.slug } : { name: thread.agent, seed: thread.agent };
};
