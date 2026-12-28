import { Deck, Decision, type DeckCard, type DeckPort, type Outcome, type Settled } from '../../../../packages/swipe-model/src';
import { ToHost, ToView } from '../../messages';
import { NeverWhere } from '../../never-again/never-again';
import type { Proposal } from '../../host/proposals/proposal';
import type { ProposalShape } from '../../host/proposals/overview';
import { PictureSide } from '../../host/proposals/pictures';
import type { PartChoice, ProposalParts } from '../../host/proposals/parts';
import { fromHost, toHost } from '../host';
import { swipe } from '../swipe-state.svelte';
import { cropChange, type Framed } from './crop-change';

export enum Shot {
  Loading = 'loading',
  Ready = 'ready',
  Missing = 'missing'
}

export type Picture = { state: Shot; png?: string; reason?: string };

export const facts = $state<{ project: string; proposals: Proposal[]; shapes: Record<string, ProposalShape>; open: (proposal: Proposal) => void; leave: () => void; talk: (card: DeckCard, note?: string) => void }>({ project: '', proposals: [], shapes: {}, open: () => undefined, leave: () => undefined, talk: () => undefined });

export const pictures = $state<Record<string, Partial<Record<PictureSide, Picture>>>>({});

export const framed = $state<Record<string, Framed>>({});

export const parted = $state<Record<string, { parts?: ProposalParts; reason?: string }>>({});

export const wantParts = (id: string) => toHost({ kind: ToHost.ProposalParts, id });

export const acceptParts = (id: string, choice: PartChoice) => toHost({ kind: ToHost.ProposalAccept, id, choice });

export const ui = $state({ open: false, dot: false });

const PROPOSAL = 'proposal:';
const DISMISSED_KEY = 'feega.swipes.dismissed';
const GONE_REASONS = new Set(['That question is no longer open', 'That question is gone', 'That card is gone']);

const readDismissed = (): Set<string> => {
  try {
    return new Set(JSON.parse(localStorage.getItem(DISMISSED_KEY) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
};

const dismissed = readDismissed();

const forget = (card: DeckCard) => {
  card.members.forEach((member) => dismissed.add(member));
  try {
    localStorage.setItem(DISMISSED_KEY, JSON.stringify([...dismissed].slice(-200)));
  } catch {
    return;
  }
};

const visible = (cards: DeckCard[]): DeckCard[] => cards.filter((card) => !card.members.every((member) => dismissed.has(member)));

export const proposalsOf = (card: DeckCard): Proposal[] => card.members.flatMap((member) => facts.proposals.filter((one) => member === `${PROPOSAL}${one.id}`));

export const proposalOf = (card: DeckCard): Proposal | null => proposalsOf(card)[0] ?? null;

export const shapeOf = (card: DeckCard): ProposalShape | undefined => {
  const proposal = proposalOf(card);

  return proposal ? facts.shapes[proposal.id] : undefined;
};

export const staleOf = (card: DeckCard): string | null => {
  const files = shapeOf(card)?.stale ?? [];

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
const known = new Set<string>();
const waiting = new Map<string, (out: Outcome) => void>();
const view = $state({ version: 0 });

const settled = (card: DeckCard, decision: Settled, out: Outcome): Outcome => {
  if (out.ok) {
    return out;
  }
  if (decision === Decision.No || GONE_REASONS.has(out.reason)) {
    forget(card);

    return { ok: true };
  }

  return out;
};

const asked = (message: (rid: string) => Parameters<typeof toHost>[0]): Promise<Outcome> => {
  const rid = `c${(counter += 1)}`;

  return new Promise((resolve) => {
    waiting.set(rid, resolve);
    toHost(message(rid));
  });
};

const port: DeckPort = {
  run: async (card, decision: Settled) => settled(card, decision, await asked((rid) => ({ kind: ToHost.SwipesRun, card, decision, rid }))),
  revert: (card, decision: Settled) => asked((rid) => ({ kind: ToHost.SwipesRevert, card, decision, rid })),
  change: () => undefined
};

const seen = <T>(read: () => T): T => {
  void view.version;

  return read();
};

const framePictures = async (id: string) => {
  const both = pictures[id];
  const before = both?.[PictureSide.Before];
  const after = both?.[PictureSide.After];
  if (before?.state !== Shot.Ready || after?.state !== Shot.Ready || framed[id]) {
    return;
  }
  const out = await cropChange(before.png!, after.png!).catch(() => null);
  out && (framed[id] = out);
};

const noticeNew = (cards: DeckCard[]) => {
  const fresh = cards.filter((card) => !known.has(card.id));
  cards.forEach((card) => known.add(card.id));
  if (fresh.length && known.size > fresh.length && !ui.open) {
    ui.dot = true;
  }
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
      void framePictures(message.id);
    }
    if (message.kind === ToView.ProposalParts) {
      parted[message.id] = { parts: message.parts, reason: message.reason };
    }
    if (message.kind !== ToView.SwipesOutcome) {
      return;
    }
    const done = waiting.get(message.rid);
    waiting.delete(message.rid);
    done?.(message.ok ? { ok: true } : { ok: false, reason: message.reason ?? '' });
    setTimeout(() => (view.version += 1));
  });
  $effect.root(() => {
    $effect(() => {
      const cards = visible(swipe.cards);
      const next = cards.map((card) => `${card.id}:${card.members.join(',')}`).join('|');
      if (next === signature) {
        return;
      }
      signature = next;
      noticeNew(cards);
      deck ? deck.sync(cards) : (deck = new Deck(cards, port));
      view.version += 1;
    });
  });
};

export const toggle = () => {
  ui.open = !ui.open;
  ui.dot = false;
};

export const close = () => {
  ui.open = false;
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

export const neverAgain = () => {
  const card = deck?.current();
  if (!card) {
    return;
  }

  toHost({ kind: ToHost.NeverAgainAdd, text: card.title, where: NeverWhere.Card });
  deck?.decide(Decision.No);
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
