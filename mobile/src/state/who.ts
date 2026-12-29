import type { Roster, Thread } from '../transport/types';

export type Who = { name: string; seed: string };

const MODE_FALLBACK = 'Feego';
const CHAT_NAME = 'Feego';

export const modeTitle = (agent: string): string => `${agent || MODE_FALLBACK} mode`;

export const whoOf = (thread: Pick<Thread, 'agent' | 'slug' | 'persona'>, roster: Roster): Who => {
  if (thread.persona) {
    return { name: thread.persona, seed: thread.agent };
  }

  const member = roster.team.find((agent) => agent.slug === thread.slug);

  return member ? { name: member.name, seed: member.slug } : { name: CHAT_NAME, seed: thread.agent };
};
