import { MESSAGE_TOOL } from './team-roster';

export type Groupmate = { to: string; name: string; provider: string; project: string; open: boolean };

const REACH = `To ask one of them, call ${MESSAGE_TOOL} with its address as to. Its reply comes back to this chat.`;
const CLOSED = ', closed';

export function groupRoster(mates: Groupmate[]): string {
  if (mates.length === 0) {
    return '';
  }
  const lines = mates.map((mate) => `- ${mate.name} (${mate.provider}, project ${mate.project}${mate.open ? '' : CLOSED}): ${mate.to}`);

  return `Chats in your group:\n${lines.join('\n')}\n${REACH}`;
}

export const groupUpdate = (roster: string): string => (roster ? `Your group changed.\n${roster}` : 'You are no longer in a group.');
