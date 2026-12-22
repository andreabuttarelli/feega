import type { AcpId } from '../host/ai/acp-agents';

export enum Hold {
  Proved = 'proved',
  WritesUnasked = 'writes-unasked',
  Unproved = 'unproved'
}

const HOLDS: Partial<Record<`${AcpId}`, Hold>> = { claude: Hold.Proved, feega: Hold.Proved, codex: Hold.WritesUnasked, opencode: Hold.WritesUnasked };

const REFUSALS: Record<Hold, ((label: string) => string) | null> = {
  [Hold.Proved]: null,
  [Hold.WritesUnasked]: (label) => `${label} can change files without asking, so I can't promise that your code stays as it is. The setup needs Claude Code. You can still ask me for each thing in this chat.`,
  [Hold.Unproved]: (label) => `I can't promise that ${label} writes only in those folders, so I don't run the setup with it. The setup needs Claude Code. You can still ask me for each thing in this chat.`
};

const PLANS: Partial<Record<`${AcpId}`, string>> = { feega: 'This uses your Feega credits.' };

export const planLine = (agent: string, label: string): string => PLANS[agent as `${AcpId}`] ?? `This runs on your own ${label} plan.`;

export const holdOf = (agent: string): Hold => HOLDS[agent as `${AcpId}`] ?? Hold.Unproved;

export const setupRefusal = (agent: string, label: string): string | null => REFUSALS[holdOf(agent)]?.(label) ?? null;
