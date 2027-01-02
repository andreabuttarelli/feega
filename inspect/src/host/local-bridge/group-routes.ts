import type { Delivered, GroupCard, GroupNote, Spent } from '../ai/group-messages';

export type GroupState = {
  card: (chat: string) => Promise<GroupCard | null>;
  receive: (note: GroupNote) => Promise<Delivered>;
  spend: (run: string) => Spent | null;
  stop: (run: string) => Promise<void>;
};

const BAD_NOTE = 'A group message needs a sender, a chat and text.';

type Body = { chat?: unknown; run?: unknown };

const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');

const isNote = (value: Partial<GroupNote> | null): value is GroupNote => Boolean(value && typeof value.to === 'string' && typeof value.text === 'string' && typeof value.run === 'string' && typeof value.origin === 'string' && typeof value.from?.chat === 'string' && typeof value.from.name === 'string' && Array.isArray(value.chats) && typeof value.messages === 'number');

export const groupRoutes = (group: GroupState): Record<string, (query: URLSearchParams, body: unknown) => Promise<unknown>> => ({
  '/group/chat': async (_query, raw) => ({ card: await group.card(textOf((raw as Body | null)?.chat)) }),
  '/group/deliver': async (_query, raw) => {
    const note = raw as Partial<GroupNote> | null;

    return isNote(note) ? group.receive(note) : { ok: false, error: BAD_NOTE };
  },
  '/group/spend': async (_query, raw) => ({ spent: group.spend(textOf((raw as Body | null)?.run)) }),
  '/group/stop': async (_query, raw) => {
    await group.stop(textOf((raw as Body | null)?.run));

    return { ok: true };
  }
});
