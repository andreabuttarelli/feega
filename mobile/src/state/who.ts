import type { Roster, Thread } from '../transport/types';

export type Who = { name: string; seed: string };

const MODE_FALLBACK = 'Agent';
const CHAT_NAME = 'Agent';
const LEAD_SLUG = 'designer';
const OLD_LEAD_NAMES = ['Feego', 'Designer'];

export const modeTitle = (agent: string): string => `${agent || MODE_FALLBACK} mode`;

export const whoOf = (thread: Pick<Thread, 'agent' | 'slug' | 'persona' | 'name'>, roster: Roster): Who => {
  const given = thread.persona ?? thread.name;
  if (given) {
    return { name: given, seed: thread.agent };
  }

  const member = roster.team.find((agent) => agent.slug === thread.slug);
  if (!member) {
    return { name: CHAT_NAME, seed: thread.agent };
  }

  const name = member.slug === LEAD_SLUG && OLD_LEAD_NAMES.includes(member.name) ? CHAT_NAME : member.name;

  return { name, seed: member.slug };
};
