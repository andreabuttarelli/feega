import { untrack } from 'svelte';
import { Decision, KIND_RULES, Risk, type DeckCard, type Outcome, type Settled } from '../../../../packages/swipe-model/src';
import { InboxMark, ToHost, ToView } from '../../messages';
import { NeverWhere } from '../../never-again/never-again';
import type { Proposal } from '../../host/proposals/proposal';
import type { ProposalShape } from '../../host/proposals/overview';
import { PictureSide } from '../../host/proposals/pictures';
import type { PartChoice, ProposalParts } from '../../host/proposals/parts';
import { fromHost, toHost } from '../host';
import { report } from '../desk-state.svelte';
import { inOrder, InboxAct, itemOf, type InboxAsk, type InboxItem } from '../inbox-item';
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

const PROPOSAL = 'proposal:';
const DISMISSED_KEY = 'feega.swipes.dismissed';
const KEPT_IDS = 200;
const GONE_REASONS = new Set(['That question is no longer open', 'That question is gone', 'That card is gone']);

const readIds = (key: string): string[] => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '[]') as string[];
  } catch {
    return [];
  }
};

const marks = $state({ dismissed: readIds(DISMISSED_KEY) });

const withIds = (key: string, held: string[], more: string[]): string[] => {
  const next = [...held.filter((id) => !more.includes(id)), ...more].slice(-KEPT_IDS);
  try {
    localStorage.setItem(key, JSON.stringify(next));
  } catch {
    return next;
  }

  return next;
};

const forget = (card: DeckCard) => {
  marks.dismissed = withIds(DISMISSED_KEY, marks.dismissed, card.members);
};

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
const waiting = new Map<string, (out: Outcome) => void>();
const decided = new Map<string, { card: DeckCard; decision: Settled }>();
const since = new Map<string, number>();

const held = $state<{ busy: string[]; gone: string[]; failures: Record<string, string>; replies: Record<string, number>; tries: Record<string, number> }>({ busy: [], gone: [], failures: {}, replies: {}, tries: {} });

const visible = $derived(swipe.cards.filter((card) => !held.gone.includes(card.id) && !card.members.every((member) => marks.dismissed.includes(member))));

const sinceOf = (card: DeckCard): number => {
  const at = Math.min(card.at, since.get(card.id) ?? card.at);
  since.set(card.id, at);

  return at;
};

const items = $derived(
  inOrder(
    visible.map((card) =>
      itemOf(card, {
        at: sinceOf(card),
        seen: card.members.every((id) => swipe.marks.seen.includes(id)),
        later: card.members.every((id) => swipe.marks.later.includes(id)),
        busy: held.busy.includes(card.id),
        failure: held.failures[card.id] ?? null,
        replies: held.replies[card.id] ?? 0,
        tries: held.tries[card.id] ?? 0
      })
    )
  )
);

export const inboxItems = (): InboxItem[] => items;

export const cardOf = (id: string): DeckCard | null => visible.find((card) => card.id === id) ?? null;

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

async function working(id: string, work: () => Promise<Outcome>): Promise<boolean> {
  if (held.busy.includes(id)) {
    return false;
  }
  held.busy = [...held.busy, id];
  delete held.failures[id];
  const out = await work();
  held.busy = held.busy.filter((one) => one !== id);
  held.tries[id] = (held.tries[id] ?? 0) + 1;
  if (!out.ok) {
    held.failures[id] = out.reason;
  }

  return out.ok;
}

async function decideCard(card: DeckCard, decision: Settled) {
  const done = await working(card.id, async () => settled(card, decision, await asked((rid) => ({ kind: ToHost.SwipesRun, card, decision, rid }))));
  if (done) {
    decided.set(card.id, { card, decision });
    held.gone = [...held.gone, card.id];
  }
}

async function replyTo(card: DeckCard, text: string) {
  const done = await working(card.id, () => asked((rid) => ({ kind: ToHost.SwipesReply, card, text, rid })));
  if (done) {
    held.replies[card.id] = (held.replies[card.id] ?? 0) + 1;
  }
}

async function undoCard(id: string) {
  const last = decided.get(id);
  if (!last) {
    return;
  }
  const done = await working(id, () => asked((rid) => ({ kind: ToHost.SwipesRevert, ...last, rid })));
  if (!done) {
    return;
  }
  decided.delete(id);
  held.gone = held.gone.filter((one) => one !== id);
  marks.dismissed = marks.dismissed.filter((one) => !last.card.members.includes(one));
}

function markCard(card: DeckCard, mark: InboxMark.Seen | InboxMark.Later) {
  swipe.marks = { ...swipe.marks, [mark]: [...swipe.marks[mark], ...card.members] };
  toHost({ kind: ToHost.InboxMark, ids: [...card.members], mark });
}

function neverCard(card: DeckCard) {
  toHost({ kind: ToHost.NeverAgainAdd, text: card.title, where: NeverWhere.Card });
  void decideCard(card, Decision.No);
}

const ACTS: Record<Exclude<InboxAct, InboxAct.Undo>, (card: DeckCard, text: string) => void> = {
  [InboxAct.Yes]: (card) => void decideCard(card, Decision.Yes),
  [InboxAct.No]: (card) => void decideCard(card, Decision.No),
  [InboxAct.Later]: (card) => markCard(card, InboxMark.Later),
  [InboxAct.Seen]: (card) => markCard(card, InboxMark.Seen),
  [InboxAct.Reply]: (card, text) => void (text.trim() && replyTo(card, text.trim())),
  [InboxAct.Talk]: (card) => facts.talk(card),
  [InboxAct.Never]: neverCard
};

export function inboxAct({ act, id, text = '' }: InboxAsk) {
  if (act === InboxAct.Undo) {
    void undoCard(id);
    return;
  }
  const card = cardOf(id);
  card && ACTS[act](card, text);
}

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
  });
  $effect.root(() => {
    $effect(() => report({ inbox: swipe.loaded ? $state.snapshot(items) : undefined, waiting: items.filter((item) => !item.later).length }));
    $effect(() => {
      const listed = new Set(swipe.cards.map((card) => card.id));
      untrack(() => (held.gone = held.gone.filter((id) => listed.has(id))));
    });
  });
};

export const current = (): DeckCard | null => cardOf(items[0]?.id ?? '');

export const failure = (): string | null => items[0]?.failure ?? null;

export const needsSure = (card: DeckCard): boolean => KIND_RULES[card.kind].risk !== Risk.Safe;
