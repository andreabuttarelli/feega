import type { Proposal } from '../host/proposals/proposal';
import type { ProposalShape } from '../host/proposals/overview';
import type { RunPullRequest, RunView } from '../host/agent-runs/run-view';
import { reviewableRuns, runTake } from './run-card';

export enum Verdict {
  Accept = 'accept',
  Discard = 'discard',
  Edit = 'edit',
  Redo = 'redo'
}

export type DeckTake = { proposal: Proposal; shape: ProposalShape; run?: { pr: RunPullRequest | null } };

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

export const filesOf = (card: DeckCard): number => card.takes.reduce((most, take) => Math.max(most, take.shape.files), 0);
