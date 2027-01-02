import { ReplyTo, type Answer, type Sent } from '../ai/ai-chat';
import type { Teammate } from '../../agents/team-roster';
import type { Groupmate } from '../../agents/group-roster';

export type TeamState = {
  list: () => Promise<Teammate[]>;
  group?: (chat: string) => Promise<Groupmate[]>;
  message: (ask: { from: string; to: string; text: string; reply: ReplyTo }) => Promise<Sent>;
  reply: (handle: string, waitMs: number) => Promise<Answer>;
};

const MAX_POLL_MS = 30_000;
const NO_TEAM = 'This editor has no agent team.';
const BAD_MESSAGE = 'A message needs from, to and text.';

type Body = { from?: unknown; to?: unknown; text?: unknown; wait?: unknown };

const REPLY_OF: Record<string, ReplyTo> = { true: ReplyTo.Poll, false: ReplyTo.Thread };

const boundedWait = (query: URLSearchParams): number => Math.min(Math.max(Number(query.get('waitMs') ?? MAX_POLL_MS) || 0, 0), MAX_POLL_MS);

export const teamRoutes = (team: TeamState | undefined): Record<string, (query: URLSearchParams, body: unknown) => Promise<unknown>> => ({
  '/team': async (query) => {
    if (!team) {
      return { error: NO_TEAM };
    }
    const chat = query.get('chat');
    const group = chat ? await team.group?.(chat) : undefined;

    return { team: await team.list(), ...(group?.length && { group }) };
  },
  '/team/message': async (_query, raw) => {
    const { from, to, text, wait } = (raw ?? {}) as Body;
    if (!team) {
      return { ok: false, error: NO_TEAM };
    }
    if (typeof from !== 'string' || typeof to !== 'string' || typeof text !== 'string' || !text.trim()) {
      return { ok: false, error: BAD_MESSAGE };
    }

    return team.message({ from, to, text, reply: REPLY_OF[String(wait === true)] });
  },
  '/team/reply': async (query) => (team ? team.reply(query.get('handle') ?? '', boundedWait(query)) : { error: NO_TEAM })
});
