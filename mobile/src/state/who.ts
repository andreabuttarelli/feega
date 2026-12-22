import type { Roster, Thread } from '../transport/types';

export type Who = { name: string; seed: string };

export const whoOf = (thread: Pick<Thread, 'agent' | 'slug'>, roster: Roster): Who => {
  const member = roster.team.find((agent) => agent.slug === thread.slug);

  return member ? { name: member.name, seed: member.slug } : { name: thread.agent, seed: thread.agent };
};
