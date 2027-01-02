import { CardKind, type Outcome, type SwipeCard } from '../../../../packages/swipe-model/src';
import { RunStatus, type RunView } from '../agent-runs/run-view';
import { HeardKind, type Heard } from '../ask-first/ask-first';
import type { Pending } from '../ask-first/book';
import { idOf, type Source } from './cards';
import { NoteState, type NoteStore } from './notes';
import type { SourceHandler } from './port';

const CANNOT_BE_BROUGHT_BACK = 'That cannot be brought back';
const OFFER_CLOSED = 'That question is no longer open';
const OFFER_GONE = 'That question is gone';
const CARD_GONE = 'That card is gone';
const RUN_FAILED = 'The work did not land';
const RUN_NOT_APPLIED = 'The work was not applied. Try again in a moment';
const RUN_NOT_DISMISSED = 'The work could not be dismissed right now. Try again in a moment';

const ok: Outcome = { ok: true };

const refused = (reason: string): Outcome => ({ ok: false, reason });

export type RunsPort = { view: (id: string) => RunView | undefined; approve: (id: string) => Promise<void>; reject: (id: string) => Promise<void> };

export const runHandler = (runs: RunsPort): SourceHandler => ({
  yes: async (key) => {
    await runs.approve(key);
    const after = runs.view(key);
    if (after?.status === RunStatus.Conflict) {
      return refused(`It clashes with your changes in ${after.conflicts.join(', ')}`);
    }

    if (after?.status === RunStatus.Failed) {
      return refused(after.note ?? RUN_FAILED);
    }

    return after ? refused(RUN_NOT_APPLIED) : ok;
  },
  no: async (key) => {
    await runs.reject(key);

    return runs.view(key) ? refused(RUN_NOT_DISMISSED) : ok;
  },
  undo: async () => refused(CANNOT_BE_BROUGHT_BACK)
});

export type OffersPort = { pending: () => Promise<Pending[]>; heard: (agent: string, text: string) => Promise<Heard> };

const ANSWER_YES = 'yes';
const ANSWER_NO = 'no';

export const offerHandler = ({ pending, heard }: OffersPort): SourceHandler => {
  async function answer(key: string, text: string): Promise<Outcome> {
    const offer = (await pending()).find((one) => one.id === key);
    if (!offer) {
      return refused(OFFER_GONE);
    }
    const out = await heard(offer.agent, text);

    return out.kind === HeardKind.Settled ? ok : refused(OFFER_CLOSED);
  }

  return { yes: (key) => answer(key, ANSWER_YES), no: (key) => answer(key, ANSWER_NO), undo: async () => refused(CANNOT_BE_BROUGHT_BACK) };
};

export type ProblemsPort = {
  cardOf: (id: string) => SwipeCard | undefined;
  task: (agent: string, text: string) => Promise<void>;
  dismiss: (ids: string[]) => Promise<void>;
  restore: (ids: string[]) => Promise<void>;
};

const taskText = (card: SwipeCard): string => {
  if (card.preview.kind !== CardKind.Problem) {
    return card.title;
  }
  const { screen, broke, fix } = card.preview;

  return [`Please fix this on ${screen}: ${broke}`, fix && `A way to fix it: ${fix}`].filter(Boolean).join('\n');
};

export const problemHandler = ({ cardOf, task, dismiss, restore }: ProblemsPort, source: Source): SourceHandler => ({
  yes: async (key) => {
    const id = idOf(source, key);
    const card = cardOf(id);
    if (!card) {
      return refused(CARD_GONE);
    }
    await task(card.agent, taskText(card));
    await dismiss([id]);

    return ok;
  },
  no: async (key) => {
    await dismiss([idOf(source, key)]);

    return ok;
  },
  undo: async (key) => {
    await restore([idOf(source, key)]);

    return ok;
  }
});

export type Say = (chat: string, text: string) => Promise<Outcome>;

const NOTE_GONE = 'That message is gone';

export const noteAnswered = (notes: Pick<NoteStore, 'load' | 'close' | 'reopen'>, say: Say) => {
  const going = new Set<string>();

  const deliver = async (key: string, text: string): Promise<Outcome> => {
    const note = await notes.load(key);
    if (note?.state !== NoteState.Waiting) {
      return refused(NOTE_GONE);
    }
    await notes.close(key);
    const out = await say(note.chat, `${note.title}\n\n${text}`);
    if (!out.ok) {
      await notes.reopen(key);
    }

    return out;
  };

  return async (key: string, text: string): Promise<Outcome> => {
    if (going.has(key)) {
      return refused(NOTE_GONE);
    }
    going.add(key);
    try {
      return await deliver(key, text);
    } finally {
      going.delete(key);
    }
  };
};

export const noteHandler = (notes: Pick<NoteStore, 'load' | 'close' | 'reopen'>, answered: ReturnType<typeof noteAnswered>): SourceHandler => ({
  yes: async (key) => answered(key, (await notes.load(key))?.answers[0] ?? ANSWER_YES),
  no: async (key) => ((await notes.close(key)) ? ok : refused(NOTE_GONE)),
  undo: async (key) => ((await notes.reopen(key)) ? ok : refused(NOTE_GONE))
});
