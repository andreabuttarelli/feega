import type { Proposal } from '../host/proposals/proposal';
import type { ProposalShape } from '../host/proposals/overview';
import type { RunPullRequest, RunView } from '../host/agent-runs/run-view';
import { ToHost, type HostMessage } from '../messages';
import { reviewableRuns, runTake } from './run-card';

export enum Verdict {
  Accept = 'accept',
  Discard = 'discard',
  Edit = 'edit',
  Redo = 'redo'
}

export type DeckTake = {
  proposal: Proposal;
  shape: ProposalShape;
  run?: { pr: RunPullRequest | null; prompt: string; summary: string; files: string[] };
};

export type DeckCard = { key: string; takes: DeckTake[] };

export const VERDICT_OF_KEY: Record<string, Verdict> = {
  ArrowRight: Verdict.Accept,
  ArrowLeft: Verdict.Discard,
  ArrowUp: Verdict.Edit,
  ArrowDown: Verdict.Redo
};

export const DRAG_COMMIT_PX = 90;

export function verdictOfDrag(dx: number, dy: number): Verdict | null {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < DRAG_COMMIT_PX) {
    return null;
  }
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx > 0 ? Verdict.Accept : Verdict.Discard;
  }

  return dy < 0 ? Verdict.Edit : Verdict.Redo;
}

export function deckOf(proposals: Proposal[], shapes: Record<string, ProposalShape>, runs: RunView[] = []): DeckCard[] {
  const cards = new Map<string, DeckCard>();

  for (const proposal of proposals) {
    const key = `${proposal.signal.kind}:${proposal.signal.fingerprint}`;
    const take = { proposal, shape: shapes[proposal.id] ?? { routes: [proposal.route], files: 0 } };
    const card = cards.get(key) ?? { key, takes: [] };
    card.takes.push(take);
    cards.set(key, card);
  }

  const runCards = reviewableRuns(runs).map((run) => ({ key: `run:${run.id}`, takes: [runTake(run)] }));

  return [...cards.values(), ...runCards];
}

export function deferCard(keys: string[], key: string): string[] {
  return [...keys.filter((item) => item !== key), key];
}

export function orderCards(cards: DeckCard[], deferred: string[], focus: string | null): DeckCard[] {
  const rankOf = (key: string) => deferred.indexOf(key);
  const fresh = cards.filter((card) => rankOf(card.key) === -1);
  const isFocused = (card: DeckCard) => card.takes.some((take) => take.proposal.id === focus);
  const later = cards.filter((card) => rankOf(card.key) !== -1).sort((a, b) => rankOf(a.key) - rankOf(b.key));

  return [...fresh.filter(isFocused), ...fresh.filter((card) => !isFocused(card)), ...later];
}

export function staleNoteOf(take: DeckTake): string | null {
  const files = take.shape.stale ?? [];

  return files.length ? `${files.join(', ')} changed since this was made. Choose Another version, Tweak or Discard.` : null;
}

export const filesOf = (card: DeckCard): number => card.takes.reduce((most, take) => Math.max(most, take.shape.files), 0);

const PROPOSAL_TITLE_MAX = 40;

const shortTitle = (raw: string): string => {
  const line = raw.split('\n').map((part) => part.trim()).find(Boolean) ?? 'Proposal';
  if (line.length <= PROPOSAL_TITLE_MAX) {
    return line;
  }

  return `${line.slice(0, PROPOSAL_TITLE_MAX).trimEnd()}…`;
};

export function proposalContextOf(take: DeckTake): string {
  const summary = take.run?.summary || take.proposal.line;
  const lines = [`Proposal: ${shortTitle(summary)}`];
  if (take.proposal.agent) {
    lines.push(`agent: ${take.proposal.agent}`);
  }
  if (take.proposal.route) {
    lines.push(`route: ${take.proposal.route}`);
  }
  if (take.run?.files.length) {
    lines.push(`files: ${take.run.files.join(', ')}`);
  }
  if (summary) {
    lines.push(`summary: ${summary}`);
  }

  return lines.join('\n');
}

export type PendingProposalEdit = { id: string; isRun: boolean };

export function withdrawMessage(edit: PendingProposalEdit): HostMessage {
  if (edit.isRun) {
    return { kind: ToHost.AgentRunReject, id: edit.id };
  }

  return { kind: ToHost.ProposalDiscard, id: edit.id };
}
