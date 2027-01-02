import { orderDeck, type DeckCard, type PageBox, type SwipeCard } from '../../../../packages/swipe-model/src';
import type { RunView } from '../agent-runs/run-view';
import type { Pending } from '../ask-first/book';
import type { DesignFinding } from '../design-audit/design-audit';
import type { AgentFinding } from '../flow-record';
import type { ProposalShape } from '../proposals/overview';
import type { Proposal } from '../proposals/proposal';
import type { RoutineRow } from '../routines/rows';
import { fromDesignFinding, fromFailedRoutine, fromFlowFinding, fromNote, fromOffer, fromOutgoing, fromProposal, fromRun } from './cards';
import type { Note } from './notes';
import type { OutgoingMessage } from './outbox';
import type { SwipeState } from './swipe-store';

export type Waiting = {
  proposals: Proposal[];
  shapes: Record<string, ProposalShape>;
  runs: RunView[];
  offers: Pending[];
  flowFindings: { flow: string; finding: AgentFinding; box?: PageBox | null }[];
  designFindings: { agent: string; finding: DesignFinding }[];
  routines: RoutineRow[];
  outgoing: OutgoingMessage[];
  notes: Note[];
};

const present = (card: SwipeCard | null): SwipeCard[] => (card ? [card] : []);

export function collectDeck(waiting: Waiting, { dismissed, hush }: SwipeState, now: number): DeckCard[] {
  const cards: SwipeCard[] = [
    ...waiting.proposals.map((proposal) => fromProposal(proposal, waiting.shapes[proposal.id])),
    ...waiting.runs.flatMap((run) => present(fromRun(run, now))),
    ...waiting.offers.map(fromOffer),
    ...waiting.flowFindings.map(({ flow, finding, box }) => fromFlowFinding(flow, finding, now, box ?? null)),
    ...waiting.designFindings.map(({ agent, finding }) => fromDesignFinding(finding, agent, now)),
    ...waiting.routines.flatMap((row) => present(fromFailedRoutine(row))),
    ...waiting.outgoing.flatMap((message) => present(fromOutgoing(message))),
    ...waiting.notes.map(fromNote)
  ];

  return orderDeck(
    cards.filter((card) => !dismissed.includes(card.id)),
    hush
  );
}
