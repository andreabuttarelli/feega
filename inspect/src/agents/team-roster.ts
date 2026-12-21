import { Reach, allows, type AgentState } from './agent-state';

export type Teammate = { slug: string; name: string; role: string; provider: string; state?: AgentState };

export const MESSAGE_TOOL = 'feega_team message';
export const TEAM_TOOL = 'feega_team agents';

const REACH = `To ask a teammate for something, call ${MESSAGE_TOOL} with its slug and your message. ${TEAM_TOOL} lists them again. Their reply comes back to you.`;

export function teamRoster(members: Teammate[], selfSlug: string): string {
  const others = members.filter((member) => member.slug !== selfSlug && allows(member, Reach.Callable));
  if (others.length === 0) {
    return '';
  }
  const lines = others.map((member) => `- ${member.name} (${member.slug}, ${member.provider}): ${member.role}`);

  return `Your team:\n${lines.join('\n')}\n${REACH}`;
}

export const teamUpdate = (roster: string): string => (roster ? `Your team changed.\n${roster}` : 'You no longer have teammates.');

export enum PeerPrefix {
  Message = 'From',
  Reply = 'Reply from'
}

export const peerPrompt = (prefix: PeerPrefix, name: string, text: string): string => `${prefix} ${name}: ${text}`;
