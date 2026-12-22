export type PrepareAsk = { chat: string; app: string; title: string; to: string; subject: string; body: string };

export type PrepareReply = { outcome: 'prepared' | 'refused'; note: string };

export type OutboxState = { prepare: (ask: PrepareAsk) => Promise<PrepareReply> };

const BAD_CALL = 'A message needs a chat, an app, a title, a recipient, a subject and a body.';
const PARTS: (keyof PrepareAsk)[] = ['chat', 'app', 'title', 'to', 'subject', 'body'];

export const outboxRoutes = (state: OutboxState): Record<string, (query: URLSearchParams, body: unknown) => Promise<unknown>> => ({
  '/outbox/prepare': async (_query, raw) => {
    const ask = (raw ?? {}) as Record<string, unknown>;
    if (!PARTS.every((part) => typeof ask[part] === 'string')) {
      return { outcome: 'refused', note: BAD_CALL };
    }

    return state.prepare(ask as PrepareAsk);
  }
});
