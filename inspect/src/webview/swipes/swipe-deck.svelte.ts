import { Deck, Decision, type DeckCard, type DeckPort, type Outcome, type Settled } from '../../../../packages/swipe-model/src';
import { ToHost, ToView } from '../../messages';
import type { Proposal } from '../../host/proposals/proposal';
import type { ProposalShape } from '../../host/proposals/overview';
import { PictureSide } from '../../host/proposals/pictures';
import { fromHost, toHost } from '../host';
import { swipe } from '../swipe-state.svelte';

export enum Shot {
  Loading = 'loading',
  Ready = 'ready',
  Missing = 'missing'
}

export type Picture = { state: Shot; png?: string; reason?: string };

export const facts = $state<{ proposals: Proposal[]; shapes: Record<string, ProposalShape>; open: (proposal: Proposal) => void; leave: () => void; talk: (card: DeckCard) => void }>({ proposals: [], shapes: {}, open: () => undefined, leave: () => undefined, talk: () => undefined });

export const pictures = $state<Record<string, Partial<Record<PictureSide, Picture>>>>({});

const PROPOSAL = 'proposal:';

export const proposalOf = (card: DeckCard): Proposal | null => {
  const id = card.members.find((member) => member.startsWith(PROPOSAL))?.slice(PROPOSAL.length);

  return facts.proposals.find((one) => one.id === id) ?? null;
};

export const staleOf = (card: DeckCard): string | null => {
  const proposal = proposalOf(card);
  const files = proposal ? (facts.shapes[proposal.id]?.stale ?? []) : [];

  return files.length ? `${files.join(', ')} changed since this was made.` : null;
};

export function wantPictures(card: DeckCard) {
  const proposal = proposalOf(card);
  if (!proposal || pictures[proposal.id]) {
    return;
  }
  pictures[proposal.id] = { [PictureSide.Before]: { state: Shot.Loading }, [PictureSide.After]: { state: Shot.Loading } };
  toHost({ kind: ToHost.ProposalPictures, id: proposal.id });
}

let counter = 0;
let started = false;
let deck: Deck | null = null;
let signature = '';
const waiting = new Map<string, (out: Outcome) => void>();
const view = $state({ version: 0 });

const asked = (message: (rid: string) => Parameters<typeof toHost>[0]): Promise<Outcome> => {
  const rid = `c${(counter += 1)}`;

  return new Promise((resolve) => {
    waiting.set(rid, resolve);
    toHost(message(rid));
  });
};

const port: DeckPort = {
  run: (card, decision: Settled) => asked((rid) => ({ kind: ToHost.SwipesRun, card, decision, rid })),
  revert: (card, decision: Settled) => asked((rid) => ({ kind: ToHost.SwipesRevert, card, decision, rid })),
  change: () => undefined
};

const seen = <T>(read: () => T): T => {
  void view.version;

  return read();
};

export const start = () => {
  if (started) {
    return;
  }
  started = true;
  fromHost((message) => {
    if (message.kind === ToView.ProposalPicture) {
      const shot: Picture = message.png ? { state: Shot.Ready, png: message.png } : { state: Shot.Missing, reason: message.reason };
      pictures[message.id] = { ...pictures[message.id], [message.side]: shot };
    }
    if (message.kind !== ToView.SwipesOutcome) {
      return;
    }
    const done = waiting.get(message.rid);
    waiting.delete(message.rid);
    done?.(message.ok ? { ok: true } : { ok: false, reason: message.reason ?? '' });
    view.version += 1;
  });
  $effect.root(() => {
    $effect(() => {
      const next = swipe.cards.map((card) => `${card.id}:${card.members.join(',')}`).join('|');
      if (next === signature) {
        return;
      }
      signature = next;
      deck ? deck.sync(swipe.cards) : (deck = new Deck(swipe.cards, port));
      view.version += 1;
    });
  });
};

export const current = () => seen(() => deck?.current() ?? null);
export const upNext = () => seen(() => deck?.upNext() ?? []);
export const progress = () => seen(() => deck?.progress() ?? { done: 0, total: 0 });
export const canUndo = () => seen(() => deck?.canUndo() ?? false);
export const failure = () => seen(() => (deck && deck.current() ? deck.failureOf(deck.current()!.id) : null));
export const unsure = () => seen(() => deck?.confirming() ?? false);
export const count = () => seen(() => (deck ? deck.upNext().length + (deck.current() ? 1 : 0) : 0));

export const decide = (decision: Decision) => {
  deck?.decide(decision);
  view.version += 1;
};

export const confirm = () => {
  deck?.confirm();
  view.version += 1;
};

export const undo = async () => {
  await deck?.undo();
  view.version += 1;
};
