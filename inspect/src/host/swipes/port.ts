import { Decision, type DeckCard, type DeckPort, type Outcome, type Settled } from '../../../../packages/swipe-model/src';
import { Source, sourceOf } from './cards';
import type { Outbox } from './outbox';

export type SourceHandler = {
  yes: (key: string) => Promise<Outcome>;
  no: (key: string) => Promise<Outcome>;
  undo: (key: string, decision: Settled) => Promise<Outcome>;
};

export type Handlers = Record<Source, SourceHandler>;

const NO_HANDLER = 'Nothing here can act on this card';

const handlerOf = (handlers: Partial<Handlers>, id: string): { handler: SourceHandler; key: string } | null => {
  const { source, key } = sourceOf(id);
  const handler = handlers[source];

  return handler ? { handler, key } : null;
};

const act = (handler: SourceHandler, key: string, decision: Settled): Promise<Outcome> => (decision === Decision.Yes ? handler.yes(key) : handler.no(key));

export function hostPort(handlers: Partial<Handlers>, openChat: (card: DeckCard) => void): DeckPort {
  async function revert(card: DeckCard, decision: Settled): Promise<Outcome> {
    for (const id of card.members) {
      const found = handlerOf(handlers, id);
      const out = found ? await found.handler.undo(found.key, decision) : { ok: false as const, reason: NO_HANDLER };
      if (!out.ok) {
        return out;
      }
    }

    return { ok: true };
  }

  async function run(card: DeckCard, decision: Settled): Promise<Outcome> {
    const done: string[] = [];

    for (const id of card.members) {
      const found = handlerOf(handlers, id);
      const out = found ? await act(found.handler, found.key, decision) : { ok: false as const, reason: NO_HANDLER };
      if (!out.ok) {
        await revert({ ...card, members: done }, decision);

        return out;
      }
      done.push(id);
    }

    return { ok: true };
  }

  return { run, revert, change: openChat };
}

export const proposalHandler = (inbox: { accept: (id: string) => Promise<Outcome>; discard: (id: string) => Promise<void>; undo: (id: string) => Promise<Outcome> }): SourceHandler => ({
  yes: (key) => inbox.accept(key),
  no: async (key) => {
    await inbox.discard(key);

    return { ok: true };
  },
  undo: (key) => inbox.undo(key)
});

const UNDO_OF_SEND = 'A message that was sent cannot be taken back';

export const outboxHandler = (box: Pick<Outbox, 'send' | 'discard' | 'restore'>): SourceHandler => ({
  yes: (key) => box.send(key),
  no: async (key) => {
    await box.discard(key);

    return { ok: true };
  },
  undo: async (key, decision) => {
    if (decision === Decision.Yes) {
      return { ok: false, reason: UNDO_OF_SEND };
    }
    await box.restore(key);

    return { ok: true };
  }
});
