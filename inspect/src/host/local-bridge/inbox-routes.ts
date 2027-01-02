export type InboxPost = { chat: string; title: string; body: string; answers: string[] };

export type InboxReply = { outcome: 'posted' | 'refused'; note: string };

export type InboxState = { post: (ask: InboxPost) => Promise<InboxReply> };

const BAD_CALL = 'An inbox message needs a chat, a title, a body and a list of answers.';
const TEXTS: (keyof InboxPost)[] = ['chat', 'title', 'body'];

const isPost = (ask: Record<string, unknown>): ask is InboxPost => TEXTS.every((part) => typeof ask[part] === 'string') && Array.isArray(ask.answers) && ask.answers.every((answer) => typeof answer === 'string');

export const inboxRoutes = (state: InboxState): Record<string, (query: URLSearchParams, body: unknown) => Promise<unknown>> => ({
  '/inbox/post': async (_query, raw) => {
    const ask = (raw ?? {}) as Record<string, unknown>;

    return isPost(ask) ? state.post(ask) : { outcome: 'refused', note: BAD_CALL };
  }
});
