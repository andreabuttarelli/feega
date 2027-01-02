import { CardKind, type DeckCard, type Outcome, type PageBox, type Settled } from '../../../../packages/swipe-model/src';
import type { RunView } from '../agent-runs/run-view';
import type { AgentFinding } from '../flow-record';
import type { Heard } from '../ask-first/ask-first';
import type { Pending } from '../ask-first/book';
import type { ProposalShape } from '../proposals/overview';
import type { Proposal } from '../proposals/proposal';
import type { RoutineRow } from '../routines/rows';
import { Source, sourceOf } from './cards';
import { collectDeck } from './collect';
import { noteAnswered, noteHandler, offerHandler, problemHandler, runHandler, type Say } from './handlers';
import type { NoteStore } from './notes';
import type { Outbox } from './outbox';
import { hostPort, outboxHandler, proposalHandler, type Handlers } from './port';
import { swipeStore } from './swipe-store';

export type SwipesDeps = {
  root: () => string;
  now: () => number;
  proposals: {
    ready: () => Promise<Proposal[]>;
    shapes: (ready: Proposal[]) => Promise<Record<string, ProposalShape>>;
    accept: (id: string) => Promise<{ ok: true } | { ok: false; reason: string }>;
    discard: (id: string) => Promise<{ ok: true } | { ok: false; reason: string }>;
    undo: (id: string) => Promise<{ ok: true } | { ok: false; reason: string }>;
  };
  runs: { list: () => RunView[]; approve: (id: string) => Promise<void>; reject: (id: string) => Promise<void> };
  offers: { pending: () => Promise<Pending[]>; heard: (agent: string, text: string) => Promise<Heard> };
  routines: () => Promise<RoutineRow[]>;
  flowFindings: () => Promise<{ flow: string; finding: AgentFinding; box?: PageBox | null }[]>;
  outgoing: Pick<Outbox, 'list' | 'send' | 'discard' | 'restore'>;
  notes: Omit<NoteStore, 'post'>;
  say: Say;
  task: (agent: string, text: string) => Promise<void>;
  openChat: (card: DeckCard) => void;
};

export function swipesSession(deps: SwipesDeps) {
  const store = swipeStore(deps.root);
  let shown: DeckCard[] = [];

  async function deck(): Promise<DeckCard[]> {
    const proposals = await deps.proposals.ready();
    const state = await store.load();
    const live = await deps.offers.pending();
    const waiting = {
      proposals,
      shapes: await deps.proposals.shapes(proposals),
      runs: deps.runs.list(),
      offers: live.filter((offer) => offer.open && offer.delivered),
      flowFindings: await deps.flowFindings(),
      designFindings: [],
      routines: await deps.routines(),
      outgoing: await deps.outgoing.list(),
      notes: await deps.notes.waiting()
    };
    shown = collectDeck(waiting, state, deps.now());

    return shown;
  }

  const cardOf = (id: string) => shown.find((card) => card.members.includes(id));

  const problems = { cardOf, task: deps.task, dismiss: store.dismiss, restore: store.restore };

  const answered = noteAnswered(deps.notes, deps.say);
  const handlers: Handlers = {
    [Source.Proposal]: proposalHandler(deps.proposals),
    [Source.Run]: runHandler({ ...deps.runs, view: (id) => deps.runs.list().find((run) => run.id === id) }),
    [Source.RunProblem]: problemHandler(problems, Source.RunProblem),
    [Source.Offer]: offerHandler(deps.offers),
    [Source.Flow]: problemHandler(problems, Source.Flow),
    [Source.Finding]: problemHandler(problems, Source.Finding),
    [Source.Routine]: problemHandler(problems, Source.Routine),
    [Source.Outbox]: outboxHandler(deps.outgoing),
    [Source.Note]: noteHandler(deps.notes, answered)
  };

  async function reply(card: DeckCard, text: string): Promise<Outcome> {
    const { source, key } = sourceOf(card.id);
    if (source === Source.Note) {
      return answered(key, text);
    }
    const about = `About "${card.title}":\n\n${text}`;
    if (card.chat) {
      return deps.say(card.chat, about);
    }

    return deps.task(card.agent, about).then(
      () => ({ ok: true }) as const,
      (error: Error) => ({ ok: false, reason: error.message })
    );
  }

  async function chatOf(card: DeckCard): Promise<string | undefined> {
    const { source, key } = sourceOf(card.id);

    return source === Source.Note ? (await deps.notes.load(key))?.chat : card.chat;
  }

  const port = hostPort(handlers, deps.openChat);

  return {
    deck,
    run: (card: DeckCard, decision: Settled) => port.run(card, decision),
    revert: (card: DeckCard, decision: Settled) => port.revert(card, decision),
    reply,
    chatOf,
    change: port.change,
    hush: async ({ agent, kind }: { agent?: string; kind?: CardKind }) => {
      if (agent) {
        await store.hushAgent(agent);
      }
      if (kind) {
        await store.hushKind(kind);
      }
    },
    unhush: async ({ agent, kind }: { agent?: string; kind?: CardKind }) => {
      if (agent) {
        await store.unhushAgent(agent);
      }
      if (kind) {
        await store.unhushKind(kind);
      }
    }
  };
}

export type SwipesSession = ReturnType<typeof swipesSession>;
