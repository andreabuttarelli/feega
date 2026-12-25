import { ToHost, ToView, type ViewMessage } from '../messages';
import { RefType, type RefCard, type RefFact, type RefSee } from '../git-ref';
import { markdown, type RefLookup } from './ai-markdown';
import { fromHost, toHost } from './host';
import { trees } from './worktree-panel.svelte';
import type { TreeRow } from '../messages';

export enum CardState {
  Loading = 'loading',
  Ready = 'ready',
  Gone = 'gone'
}

export type Anchor = { left: number; top: number; bottom: number };

export type OpenCard = { token: string; type: RefType; anchor: Anchor; state: CardState; card: RefCard | null; asking: boolean; note: string | null };

const known = $state<{ facts: Record<string, RefFact | null> }>({ facts: {} });
const asked = new Set<string>();
const shown = $state<{ open: OpenCard | null }>({ open: null });
const waiting = $state<{ token: string | null }>({ token: null });

export const refLookup: RefLookup = (token) => known.facts[token];

export const openCard = (): OpenCard | null => shown.open;

export function unaskedRefs(texts: string[]): string[] {
  const wanted = new Set<string>();
  texts.forEach((text) => markdown(text, undefined, (token) => (wanted.add(token), undefined)));
  const fresh = [...wanted].filter((token) => !asked.has(token));
  fresh.forEach((token) => asked.add(token));

  return fresh;
}

export function askRefs(tokens: string[]) {
  tokens.length && toHost({ kind: ToHost.GitRefs, tokens });
}

export function forgetMissingRefs() {
  const kept = Object.entries(known.facts).filter(([, fact]) => fact !== null);
  Object.keys(known.facts).forEach((token) => known.facts[token] === null && asked.delete(token));
  known.facts = Object.fromEntries(kept);
}

const rowOf = (branch: string, path: string | null): TreeRow => ({ path, branch, current: false, primary: false, running: false, pr: null, run: null, chats: [] });

function showNext(see: RefSee) {
  const here = trees.view?.trees.find((row) => row.current);
  if (!here?.path) {
    return false;
  }
  const row = see.path ? trees.view?.trees.find((each) => each.path === see.path) : undefined;
  if (row) {
    trees.compare = { base: here, tree: row };

    return true;
  }
  if (see.rev) {
    waiting.token = see.rev;
    toHost({ kind: ToHost.TreePeek, branch: see.rev });

    return true;
  }

  return false;
}

export function peekedRef(): void {
  const rev = waiting.token;
  const found = rev ? trees.peeked[rev] : undefined;
  const here = trees.view?.trees.find((row) => row.current);
  if (!rev || !found || !here) {
    return;
  }
  waiting.token = null;
  if (found.path) {
    trees.compare = { base: here, tree: rowOf(rev, found.path) };
    closeCard();

    return;
  }
  shown.open && (shown.open = { ...shown.open, asking: false, note: found.reason ?? `Could not open ${rev}.` });
}

export function refsHeard(message: ViewMessage) {
  if (message.kind === ToView.GitRefs) {
    known.facts = { ...known.facts, ...message.found };

    return;
  }
  const open = shown.open;
  if (message.kind === ToView.GitRefCard && open?.token === message.token) {
    shown.open = { ...open, card: message.card, state: message.card ? CardState.Ready : CardState.Gone };

    return;
  }
  if (message.kind === ToView.GitRefSee && open?.token === message.see.token) {
    const done = message.see.reason === null && showNext(message.see);
    if (done && message.see.path) {
      closeCard();

      return;
    }
    shown.open = { ...open, asking: done, note: message.see.reason ?? (done ? null : 'Nothing to show.') };
  }
}

fromHost(refsHeard);

export function openRefChip(event: MouseEvent): boolean {
  const chip = (event.target as Element).closest<HTMLElement>('.ref-chip');
  if (!chip?.dataset.ref) {
    return false;
  }
  trees.view ?? toHost({ kind: ToHost.Trees });
  const box = chip.getBoundingClientRect();
  const token = chip.dataset.ref;
  shown.open = { token, type: chip.dataset.type as RefType, anchor: { left: box.left, top: box.top, bottom: box.bottom }, state: CardState.Loading, card: null, asking: false, note: null };
  toHost({ kind: ToHost.GitRefCard, token });

  return true;
}

export function closeCard() {
  shown.open = null;
  waiting.token = null;
}

export function seeRef(confirmed: boolean) {
  const open = shown.open;
  if (!open) {
    return;
  }
  shown.open = { ...open, asking: true, note: null };
  toHost({ kind: ToHost.GitRefSee, token: open.token, confirmed });
}

export const canSee = (card: RefCard): boolean => card.type !== RefType.Issue;

export const needsConfirm = (card: RefCard): boolean => card.fork !== null;
