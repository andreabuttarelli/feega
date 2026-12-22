import { NotifyOutcome, type NotifyReply } from '../notify/notify-host';

export type NotifyState = { send: (ask: { chat: string; text: string }) => Promise<NotifyReply> };

const BAD_CALL = 'A message needs a chat and some text.';

type Body = { chat?: unknown; text?: unknown };

export const notifyRoutes = (state: NotifyState): Record<string, (query: URLSearchParams, body: unknown) => Promise<unknown>> => ({
  '/notify/send': async (_query, raw) => {
    const { chat, text } = (raw ?? {}) as Body;
    if (typeof chat !== 'string' || !chat || typeof text !== 'string') {
      return { outcome: NotifyOutcome.Refused, note: BAD_CALL };
    }

    return state.send({ chat, text });
  }
});
