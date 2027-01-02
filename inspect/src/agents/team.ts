export type Run = { messages: number; stopped: boolean };

export type Turn = { run: Run; chain: string[]; chats: string[] };

export enum Refusal {
  Self = 'self',
  Cycle = 'cycle',
  Depth = 'depth',
  Budget = 'budget',
  Stopped = 'stopped',
  Deadlock = 'deadlock'
}

export const TEAM_LIMITS = { maxDepth: 4, maxMessages: 8 } as const;

export type Ask = { chain: string[]; to: string; run: Run; blocked: boolean };

type Rule = { refusal: Refusal; breaks: (ask: Ask) => boolean; text: (ask: Ask) => string };

const RULES: Rule[] = [
  { refusal: Refusal.Stopped, breaks: ({ run }) => run.stopped, text: () => 'The user stopped this chain of messages. Do not message anyone else.' },
  { refusal: Refusal.Self, breaks: ({ chain, to }) => chain.at(-1) === to, text: () => 'You cannot message yourself.' },
  { refusal: Refusal.Cycle, breaks: ({ chain, to }) => chain.includes(to), text: ({ chain, to }) => `${to} is already in this conversation (${chain.join(' > ')}). Answer with what you have instead of messaging back.` },
  { refusal: Refusal.Depth, breaks: ({ chain }) => chain.length > TEAM_LIMITS.maxDepth, text: () => `This conversation is already ${TEAM_LIMITS.maxDepth} agents deep. Answer with what you have.` },
  { refusal: Refusal.Budget, breaks: ({ run }) => run.messages >= TEAM_LIMITS.maxMessages, text: () => `This request already used ${TEAM_LIMITS.maxMessages} agent messages. Answer with what you have.` },
  { refusal: Refusal.Deadlock, breaks: ({ blocked }) => blocked, text: ({ to }) => `${to} is waiting for you. Send your message without waiting, or answer them first.` }
];

export const vet = (ask: Ask): Refusal | null => RULES.find((rule) => rule.breaks(ask))?.refusal ?? null;

export const refusalText = (refusal: Refusal, ask: Ask): string => RULES.find((rule) => rule.refusal === refusal)!.text(ask);
